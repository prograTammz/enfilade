import * as THREE from 'three/webgpu';
import { cameraViewMatrix, float, materialColor, normalView, normalViewGeometry, normalWorldGeometry, output, positionViewDirection, positionWorld, texture, vec3, vec4 } from 'three/tsl';
import type { PlacedItem } from '../home-builder/items.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import type { Item } from '../scene-contract/home.ts';
import { drawLetters, LETTERS_SIZE } from '../asset-pipeline/letters.ts';
import type { Corners } from './flat-mirror.ts';
import type { FindMaterial } from './materials.ts';
import { findFacesOf, type Mirrors } from './mirrors.ts';
import { LIGHT_START, layOutItemLight } from './item-light.ts';
import { shineAsBulb, shineAsCloth, type Shining } from './lamp-shine.ts';
import { findPlace, openPieces, type Furniture, type Piece } from './pieces.ts';
import { ROOM_NUMBER } from './probe-light.ts';
import type { Reflections } from './reflections.ts';
import type { RoomLight, Seen } from './room-light.ts';
import { JOINT, SHADOW_LAYER, type SunLight } from './sun.ts';

type FindMadeMaterial = (part: MadePart, item: Item, hasOwnLight: boolean) => THREE.Material;

const SHARPNESS = 8;
const SEEN_THROUGH = 0.3;
const PASSED_ON = 0.72;
const DENSER = 0.22;
const EDGE_ON = 0.2;
const SCATTERED = 0.4;
const INK_ROUGHNESS = 0.55;
const GLASS_SHINE = 0.04;
const ABOVE = 0.002;

const moveCorners = (corners: Corners, place: THREE.Matrix4): Corners => corners.map((corner) => new THREE.Vector3(...corner).applyMatrix4(place).toArray()) as unknown as Corners;

function shade(mesh: THREE.Mesh, group: readonly PlacedItem[], light: RoomLight, starts: readonly (number | undefined)[]): THREE.Mesh {
  const setEach = (name: string, values: readonly number[]): void => void mesh.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(values), 1));
  setEach(ROOM_NUMBER, group.map(({ item }) => light.numberOf(item.room)));
  if (starts[0] !== undefined) setEach(LIGHT_START, starts as readonly number[]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(SHADOW_LAYER);
  return mesh;
}

function buildMade(placed: PlacedItem, pieces: readonly Piece[], light: RoomLight, starts: readonly number[] | undefined, findMaterial: FindMadeMaterial, mirrors: Pick<Mirrors, 'add'>): readonly THREE.Mesh[] {
  return pieces.map(({ geometry, part }, index) => {
    const mesh = new THREE.Mesh(geometry, findMaterial(part!, placed.item, starts !== undefined));
    mesh.applyMatrix4(findPlace(placed));
    mesh.name = placed.item.id;
    shade(mesh, [placed], light, [starts?.[index]]);
    if (part!.look !== undefined) mesh.layers.disable(SHADOW_LAYER);
    const glass = part!.look === undefined ? findFacesOf(geometry, mesh.material as THREE.MeshStandardNodeMaterial, mesh.matrix) : [];
    if (glass.length > 0) mirrors.add(mesh, glass, placed.item.room);
    return mesh;
  });
}

function takeMaterial(source: THREE.MeshStandardMaterial, shine: THREE.Node<'vec3'>, sun: SunLight, reflection: THREE.Node): THREE.MeshStandardNodeMaterial {
  const material = Object.assign(new THREE.MeshStandardNodeMaterial(), Object.fromEntries(Object.entries(source).filter(([key]) => !['uuid', 'type', 'defines'].includes(key))));
  for (const picture of [source.map, source.normalMap, source.roughnessMap, source.metalnessMap]) if (picture) picture.anisotropy = SHARPNESS;
  material.lightMapNode = shine;
  material.envNode = reflection;
  keepSunnySidesLit(material, sun);
  return material;
}

function keepSunnySidesLit(material: THREE.MeshStandardNodeMaterial, { towards, blur }: SunLight): void {
  const sun = vec3(...towards);
  const facing = normalWorldGeometry.dot(sun);
  const lifted = normalWorldGeometry.mul(facing.mul(facing).oneMinus().max(0).sqrt().mul(blur));
  material.receivedShadowPositionNode = positionWorld.add(sun.mul(JOINT + ABOVE)).add(lifted);
}

function letLightThrough(material: THREE.MeshStandardNodeMaterial, sun: SunLight): void {
  const towards = cameraViewMatrix.mul(vec4(...sun.towards, 0)).xyz;
  const layers = normalViewGeometry.dot(positionViewDirection).abs().max(EDGE_ON).reciprocal();
  material.normalNode = normalViewGeometry.mul(normalViewGeometry.dot(towards).sign()).add(towards.mul(SCATTERED)).normalize();
  material.colorNode = vec3((material.colorNode ?? materialColor) as THREE.Node<'vec3'>).mul(PASSED_ON).mul(layers.mul(DENSER).negate().exp());
  material.opacityNode = float(SEEN_THROUGH).pow(layers).oneMinus();
  material.side = THREE.DoubleSide;
  material.transparent = true;

}

function makeClear(material: THREE.MeshStandardNodeMaterial): void {
  const kept = normalView.dot(positionViewDirection).abs().oneMinus().pow(5).mul(1 - GLASS_SHINE).add(GLASS_SHINE).oneMinus();
  material.colorNode = vec3(0);
  material.outputNode = vec4(output.rgb.mul(kept.mul(kept).add(1)), kept.mul(kept).oneMinus());
  Object.assign(material, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
}

function createPrint(): THREE.MeshStandardNodeMaterial {
  const letters = new THREE.DataTexture(drawLetters(), ...LETTERS_SIZE, THREE.RedFormat, THREE.UnsignedByteType);
  [letters.minFilter, letters.magFilter] = [THREE.LinearMipmapLinearFilter, THREE.LinearFilter];
  letters.generateMipmaps = true;
  letters.anisotropy = SHARPNESS;
  letters.needsUpdate = true;
  const material = new THREE.MeshStandardNodeMaterial({ roughness: INK_ROUGHNESS, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  material.opacityNode = texture(letters).r;
  return material;
}

export async function buildFurniture(furniture: Furniture, light: RoomLight, sun: SunLight, reflections: Reflections, mirrors: Pick<Mirrors, 'add'>, findOwn: FindMaterial, lamps: readonly Shining[] = []): Promise<readonly THREE.Mesh[]> {
  const { placed } = furniture;
  const piecesOf = await openPieces(furniture);
  const { starts } = layOutItemLight(placed, piecesOf);
  const lit = new Map<string, THREE.MeshStandardNodeMaterial>();
  const lightFor = (room: string, hasOwnLight: boolean, seen: Seen): THREE.Node<'vec3'> => (hasOwnLight ? light.onLargeItems(room, seen) : light.onFurniture(room));
  const findMaterial: FindMadeMaterial = ({ material: name, look, glow, colours }, { id, room }, hasOwnLight) => {
    const shining = glow && lamps.find(({ lamp }) => lamp.lamp.item === id);
    const key = `${look === 'print' ? '' : name} ${look} ${colours !== undefined} ${room} ${hasOwnLight} ${shining ? `${glow} ${id}` : ''}`;
    const known = lit.get(key);
    if (known) return known;
    const material = look === 'print' ? createPrint() : findOwn(name).clone();
    material.vertexColors = colours !== undefined;
    material.envNode = reflections.in(room);
    material.lightMapNode = lightFor(room, hasOwnLight, look === 'sheer' ? 'through' : 'one-sided');
    keepSunnySidesLit(material, sun);
    if (look === 'sheer') letLightThrough(material, sun);
    if (look === 'glass') makeClear(material);
    if (shining) (glow === 'bulb' ? shineAsBulb : shineAsCloth)(material, shining);
    lit.set(key, material);
    return material;
  };
  const buildModel = (group: readonly PlacedItem[]): readonly THREE.Mesh[] => {
    const { model, room } = group[0]!.item as { readonly model: string; readonly room: string };
    const startsOf = (one: PlacedItem): readonly number[] | undefined => starts.get(one.item.id);
    return piecesOf(group[0]!).flatMap(({ geometry, place, material: source, isTwoSided }, piece) => {
      const material = takeMaterial(source!, lightFor(room, startsOf(group[0]!) !== undefined, isTwoSided ? 'two-sided' : 'one-sided'), sun, reflections.in(room));
      const glass = findFacesOf(geometry, material, place);
      const isMirror = glass.length > 0;
      return (isMirror ? group.map((one) => [one]) : [group]).map((some) => {
        const mesh = new THREE.InstancedMesh(geometry.clone(), material, some.length);
        some.forEach((one, index) => mesh.setMatrixAt(index, findPlace(one).multiply(place)));
        mesh.name = model;
        if (isMirror) mirrors.add(mesh, glass.map((corners) => moveCorners(corners, findPlace(some[0]!))), room);
        return shade(mesh, some, light, some.map((one) => startsOf(one)?.[piece]));
      });
    });
  };
  const groups = [...Map.groupBy(placed.filter(({ item }) => item.model !== undefined), ({ item }) => `${item.model} ${item.room}`).values()];
  return [...groups.flatMap(buildModel), ...placed.filter(({ item }) => item.model === undefined).flatMap((one) => buildMade(one, piecesOf(one), light, starts.get(one.item.id), findMaterial, mirrors))];
}
