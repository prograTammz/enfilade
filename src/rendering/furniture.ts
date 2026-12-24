import * as THREE from 'three/webgpu';
import { cameraViewMatrix, float, materialColor, normalView, normalViewGeometry, normalWorldGeometry, output, positionViewDirection, positionWorld, texture, vec3, vec4 } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlacedItem } from '../home-builder/items.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import { drawLetters, LETTERS_SIZE } from '../asset-pipeline/letters.ts';
import type { Corners } from './flat-mirror.ts';
import type { FindMaterial } from './materials.ts';
import { findFacesOf, type Mirrors } from './mirrors.ts';
import { ROOM_NUMBER } from './probe-light.ts';
import type { Reflections } from './reflections.ts';
import type { RoomLight } from './room-light.ts';
import { JOINT, SHADOW_LAYER, type SunLight } from './sun.ts';

export interface Furniture {
  readonly placed: readonly PlacedItem[];
  readonly files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

type FindMadeMaterial = (name: string, look: MadePart['look'], isColoured: boolean, room: string) => THREE.Material;

const SHARPNESS = 8;
const SEEN_THROUGH = 0.3;
const PASSED_ON = 0.72;
const DENSER = 0.22;
const EDGE_ON = 0.2;
const SCATTERED = 0.4;
const INK_ROUGHNESS = 0.55;
const GLASS_SHINE = 0.04;
const ABOVE = 0.002;

function findPlace({ item: { at }, low, way: [cos, sin] }: PlacedItem): THREE.Matrix4 {
  return new THREE.Matrix4().set(cos, 0, -sin, at[0], 0, 1, 0, low, sin, 0, cos, at[1], 0, 0, 0, 1);
}

const moveCorners = (corners: Corners, place: THREE.Matrix4): Corners => corners.map((corner) => new THREE.Vector3(...corner).applyMatrix4(place).toArray()) as unknown as Corners;

function shade(mesh: THREE.Mesh, group: readonly PlacedItem[], light: RoomLight): THREE.Mesh {
  mesh.geometry.setAttribute(ROOM_NUMBER, new THREE.InstancedBufferAttribute(Float32Array.from(group, ({ item }) => light.numberOf(item.room)), 1));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(SHADOW_LAYER);
  return mesh;
}

function buildMade(placed: PlacedItem, parts: readonly MadePart[], light: RoomLight, findMaterial: FindMadeMaterial, mirrors: Pick<Mirrors, 'add'>): readonly THREE.Mesh[] {
  return parts.filter(({ look }) => look !== 'hidden').map(({ material: name, look, positions, normals, places, colours, indices }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
    if (colours) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex([...indices]);
    const mesh = new THREE.Mesh(geometry, findMaterial(name, look, colours !== undefined, placed.item.room));
    mesh.applyMatrix4(findPlace(placed));
    mesh.name = placed.item.id;
    shade(mesh, [placed], light);
    if (look !== undefined) mesh.layers.disable(SHADOW_LAYER);
    const glass = look === undefined ? findFacesOf(geometry, mesh.material as THREE.MeshStandardNodeMaterial, mesh.matrix) : [];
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

export async function buildFurniture({ placed, files, made }: Furniture, light: RoomLight, sun: SunLight, reflections: Reflections, mirrors: Pick<Mirrors, 'add'>, findOwn: FindMaterial): Promise<readonly THREE.Mesh[]> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const groups = [...Map.groupBy(placed.filter(({ item }) => item.model !== undefined), ({ item }) => `${item.model} ${item.room}`)];
  const lit = new Map<string, THREE.MeshStandardNodeMaterial>();
  const findMaterial: FindMadeMaterial = (name, look, isColoured, room) => {
    const key = `${look === 'print' ? '' : name} ${look} ${isColoured} ${room}`;
    const known = lit.get(key);
    if (known) return known;
    const material = look === 'print' ? createPrint() : findOwn(name).clone();
    material.vertexColors = isColoured;
    material.envNode = reflections.in(room);
    material.lightMapNode = light.onFurniture(room);
    keepSunnySidesLit(material, sun);
    if (look === 'sheer') letLightThrough(material, sun);
    if (look === 'glass') makeClear(material);
    lit.set(key, material);
    return material;
  };
  const built = await Promise.all(
    groups.map(async ([, group]) => {
      const { model, room } = group[0]!.item as { readonly model: string; readonly room: string };
      const { scene } = await loader.parseAsync(files.get(model)!.buffer, '');
      scene.updateMatrixWorld(true);
      const parts: THREE.Mesh[] = [];
      scene.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const geometry = part.geometry as THREE.BufferGeometry;

        const material = takeMaterial(part.material as THREE.MeshStandardMaterial, light.onFurniture(room), sun, reflections.in(room));
        const glass = findFacesOf(geometry, material, part.matrixWorld);
        const isMirror = glass.length > 0;
        for (const some of isMirror ? group.map((one) => [one]) : [group]) {
          const mesh = new THREE.InstancedMesh(isMirror ? geometry.clone() : geometry, material, some.length);
          some.forEach((one, index) => mesh.setMatrixAt(index, findPlace(one).multiply(part.matrixWorld)));
          mesh.name = model;
          if (isMirror) mirrors.add(mesh, glass.map((corners) => moveCorners(corners, findPlace(some[0]!))), room);
          parts.push(shade(mesh, some, light));
        }
      });
      return parts;
    }),
  );
  return [...built.flat(), ...placed.flatMap((one) => (made.has(one.item.id) ? buildMade(one, made.get(one.item.id)!, light, findMaterial, mirrors) : []))];
}
