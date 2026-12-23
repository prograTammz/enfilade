import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlacedItem } from '../home-builder/items.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import type { Colour } from './eye.ts';
import type { FindMaterial } from './materials.ts';
import { SHADOW_LAYER } from './sun.ts';

export interface Furniture {
  readonly placed: readonly PlacedItem[];
  readonly files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

const ROOM_LIGHT = 'roomLight';
const SHARPNESS = 8;

function findPlace({ item: { at }, low, way: [cos, sin] }: PlacedItem): THREE.Matrix4 {
  return new THREE.Matrix4().set(cos, 0, -sin, at[0], 0, 1, 0, low, sin, 0, cos, at[1], 0, 0, 0, 1);
}

function shade(mesh: THREE.InstancedMesh, group: readonly PlacedItem[], lightIn: ReadonlyMap<string, Colour> | null): THREE.InstancedMesh {
  if (lightIn) mesh.geometry.setAttribute(ROOM_LIGHT, new THREE.InstancedBufferAttribute(new Float32Array(group.flatMap(({ item }) => lightIn.get(item.room)!)), 3));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.layers.enable(SHADOW_LAYER);
  return mesh;
}

function buildMade(placed: PlacedItem, parts: readonly MadePart[], lightIn: ReadonlyMap<string, Colour> | null, findMaterial: FindMaterial): readonly THREE.InstancedMesh[] {
  return parts.map(({ material: name, positions, normals, places, indices }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
    geometry.setIndex([...indices]);
    const mesh = new THREE.InstancedMesh(geometry, findMaterial(name), 1);
    mesh.setMatrixAt(0, findPlace(placed));
    mesh.name = placed.item.id;
    return shade(mesh, [placed], lightIn);
  });
}

function takeMaterial(source: THREE.MeshStandardMaterial, isLit: boolean): THREE.MeshStandardNodeMaterial {
  const material = Object.assign(new THREE.MeshStandardNodeMaterial(), Object.fromEntries(Object.entries(source).filter(([key]) => !['uuid', 'type', 'defines'].includes(key))));
  for (const picture of [source.map, source.normalMap, source.roughnessMap, source.metalnessMap]) if (picture) picture.anisotropy = SHARPNESS;
  if (isLit) material.lightMapNode = attribute(ROOM_LIGHT, 'vec3');
  return material;
}

export async function buildFurniture({ placed, files, made }: Furniture, lightIn: ReadonlyMap<string, Colour> | null, findOwn: FindMaterial): Promise<readonly THREE.InstancedMesh[]> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const groups = [...Map.groupBy(placed.filter(({ item }) => item.model !== undefined), ({ item }) => item.model!)];
  const lit = new Map<string, THREE.MeshStandardNodeMaterial>();
  const findMaterial: FindMaterial = (name) => {
    const material = lit.get(name) ?? findOwn(name).clone();
    if (lightIn) material.lightMapNode = attribute(ROOM_LIGHT, 'vec3');
    lit.set(name, material);
    return material;
  };
  const built = await Promise.all(
    groups.map(async ([model, group]) => {
      const { scene } = await loader.parseAsync(files.get(model)!.buffer, '');
      scene.updateMatrixWorld(true);
      const parts: THREE.InstancedMesh[] = [];
      scene.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const geometry = part.geometry as THREE.BufferGeometry;

        const mesh = new THREE.InstancedMesh(geometry, takeMaterial(part.material as THREE.MeshStandardMaterial, lightIn !== null), group.length);
        group.forEach((one, index) => mesh.setMatrixAt(index, findPlace(one).multiply(part.matrixWorld)));
        mesh.name = model;
        parts.push(shade(mesh, group, lightIn));
      });
      return parts;
    }),
  );
  return [...built.flat(), ...placed.flatMap((one) => (made.has(one.item.id) ? buildMade(one, made.get(one.item.id)!, lightIn, findMaterial) : []))];
}
