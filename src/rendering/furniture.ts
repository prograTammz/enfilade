import * as THREE from 'three/webgpu';
import { normalView, normalWorldGeometry, output, positionViewDirection, positionWorld, texture, vec3, vec4 } from 'three/tsl';
import { moveJoint, type Joint } from '../home-builder/joints.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import type { Item } from '../scene-contract/home.ts';
import { drawLetters, LETTERS_SIZE } from '../asset-pipeline/letters.ts';
import { addFuzz } from './cloth-look.ts';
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
import { glowAsLeaf, letLightThrough } from './thin.ts';

type FindMadeMaterial = (part: MadePart, item: Item, hasOwnLight: boolean) => THREE.Material;

const SHARPNESS = 8;
const INK_ROUGHNESS = 0.55;
const GLASS_SHINE = 0.04;
const ABOVE = 0.002;
const ABOVE_LEAF = 0.015;
const BLIND_OVERLAP = 0.02;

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

export interface MovingMesh {
  readonly joint: Joint;
  readonly mesh: THREE.Mesh;
  readonly place: THREE.Matrix4;
  readonly isBlind?: true;
}

export function moveMesh({ joint, mesh, place, isBlind }: MovingMesh, share: number): void {
  const { rows, shift } = moveJoint(joint, share);
  const own = new THREE.Matrix4().set(...rows[0], shift[0], ...rows[1], shift[1], ...rows[2], shift[2], 0, 0, 0, 1);
  if (isBlind) {
    const { at: [stays], by: [wider] } = joint.stretch!;
    const reach = share * (1 + BLIND_OVERLAP / ((joint.high[0] - joint.low[0]) * wider));
    own.multiply(new THREE.Matrix4().set(reach, 0, 0, stays * (1 - reach), 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
    mesh.visible = share > 0;
    if (!mesh.visible) return;
  }
  own.premultiply(place).decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.updateMatrixWorld();
}

function buildBlind({ low, high }: Joint): THREE.Mesh {
  const [wide, tall] = [high[0] - low[0], high[1] - low[1]];
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall).translate(low[0] + wide / 2, low[1] + tall / 2, high[2]), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
  mesh.name = 'blind';
  mesh.castShadow = true;
  mesh.visible = false;
  mesh.layers.set(SHADOW_LAYER);
  return mesh;
}

function buildMade(placed: PlacedItem, pieces: readonly Piece[], light: RoomLight, starts: readonly (number | undefined)[] | undefined, findMaterial: FindMadeMaterial, mirrors: Pick<Mirrors, 'add'>, moving: MovingMesh[]): readonly THREE.Mesh[] {
  const blinds = pieces.flatMap(({ part }) => (part!.joint?.stretch ? [{ joint: part!.joint, mesh: buildBlind(part!.joint), place: findPlace(placed), isBlind: true } as const] : []));
  moving.push(...blinds);
  const meshes = pieces.map(({ geometry, part }, index) => {
    const mesh = new THREE.Mesh(geometry, findMaterial(part!, placed.item, starts?.[index] !== undefined));
    mesh.applyMatrix4(findPlace(placed));
    mesh.name = placed.item.id;
    shade(mesh, [placed], light, [starts?.[index]]);
    if (part!.joint) moving.push({ joint: part!.joint, mesh, place: findPlace(placed) });
    if (part!.look !== undefined) mesh.layers.disable(SHADOW_LAYER);
    const glass = part!.look === undefined && !part!.joint ? findFacesOf(geometry, mesh.material as THREE.MeshStandardNodeMaterial, mesh.matrix) : [];
    if (glass.length > 0) mirrors.add(mesh, glass, placed.item.room);
    return mesh;
  });
  return [...meshes, ...blinds.map(({ mesh }) => mesh)];
}

function takeMaterial(source: THREE.MeshStandardMaterial, shine: THREE.Node<'vec3'>, sun: SunLight, reflection: THREE.Node): THREE.MeshStandardNodeMaterial {
  const material = Object.assign(new THREE.MeshStandardNodeMaterial(), Object.fromEntries(Object.entries(source).filter(([key]) => !['uuid', 'type', 'defines'].includes(key))));
  for (const picture of [source.map, source.normalMap, source.roughnessMap, source.metalnessMap]) if (picture) picture.anisotropy = SHARPNESS;
  material.lightMapNode = shine;
  material.envNode = reflection;
  const isLeaf = source.alphaTest > 0 && source.metalness === 0;
  keepSunnySidesLit(material, sun, isLeaf ? ABOVE_LEAF : ABOVE);
  if (isLeaf) glowAsLeaf(material);
  return material;
}

function keepSunnySidesLit(material: THREE.MeshStandardNodeMaterial, { towards, blur }: SunLight, above = ABOVE): void {
  const sun = vec3(...towards);
  const facing = normalWorldGeometry.dot(sun);
  const lifted = normalWorldGeometry.mul(facing.mul(facing).oneMinus().max(0).sqrt().mul(blur));
  material.receivedShadowPositionNode = positionWorld.add(sun.mul(JOINT + above)).add(lifted);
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

export async function buildFurniture(furniture: Furniture, light: RoomLight, sun: SunLight, reflections: Reflections, mirrors: Pick<Mirrors, 'add'>, findOwn: FindMaterial, lamps: readonly Shining[] = []): Promise<{ readonly meshes: readonly THREE.Mesh[]; readonly moving: readonly MovingMesh[] }> {
  const moving: MovingMesh[] = [];
  const { placed } = furniture;
  const piecesOf = await openPieces(furniture);
  const { starts } = layOutItemLight(placed, piecesOf);
  const lit = new Map<string, THREE.MeshStandardNodeMaterial>();
  const lightFor = (room: string, hasOwnLight: boolean, seen: Seen): THREE.Node<'vec3'> => (hasOwnLight ? light.onLargeItems(room, seen) : light.onFurniture(room));
  const findMaterial: FindMadeMaterial = ({ material: name, look, glow, feel, colours }, { id, room }, hasOwnLight) => {
    const shining = glow && lamps.find(({ lamp }) => lamp.lamp.item === id);
    const key = `${look === 'print' ? '' : name} ${look} ${feel} ${colours !== undefined} ${room} ${hasOwnLight} ${shining ? `${glow} ${id}` : ''}`;
    const known = lit.get(key);
    if (known) return known;
    const material = look === 'print' ? createPrint() : findOwn(name).clone();
    material.vertexColors = colours !== undefined;
    material.envNode = reflections.in(room);
    material.lightMapNode = lightFor(room, hasOwnLight, look === 'sheer' ? 'through' : 'one-sided');
    keepSunnySidesLit(material, sun);
    if (look === 'sheer') letLightThrough(material);
    if (look === 'glass') makeClear(material);
    if (feel === 'cloth') addFuzz(material);
    if (shining) (glow === 'bulb' ? shineAsBulb : shineAsCloth)(material, shining);
    lit.set(key, material);
    return material;
  };
  const buildModel = (group: readonly PlacedItem[]): readonly THREE.Mesh[] => {
    const { model, room } = group[0]!.item as { readonly model: string; readonly room: string };
    const startsOf = (one: PlacedItem): readonly (number | undefined)[] | undefined => starts.get(one.item.id);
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
  const meshes = [...groups.flatMap(buildModel), ...placed.filter(({ item }) => item.model === undefined).flatMap((one) => buildMade(one, piecesOf(one), light, starts.get(one.item.id), findMaterial, mirrors, moving))];
  return { meshes, moving };
}
