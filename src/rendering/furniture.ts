import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlacedItem } from '../home-builder/items.ts';
import type { Colour } from './eye.ts';
import { SHADOW_LAYER } from './sun.ts';

export interface Furniture {
  readonly placed: readonly PlacedItem[];
  readonly files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
}

const ROOM_LIGHT = 'roomLight';
const SHARPNESS = 8;

function findPlace({ item: { at }, low, way: [cos, sin] }: PlacedItem): THREE.Matrix4 {
  return new THREE.Matrix4().set(cos, 0, -sin, at[0], 0, 1, 0, low, sin, 0, cos, at[1], 0, 0, 0, 1);
}

function takeMaterial(source: THREE.MeshStandardMaterial, isLit: boolean): THREE.MeshStandardNodeMaterial {
  const material = Object.assign(new THREE.MeshStandardNodeMaterial(), Object.fromEntries(Object.entries(source).filter(([key]) => !['uuid', 'type', 'defines'].includes(key))));
  for (const picture of [source.map, source.normalMap, source.roughnessMap, source.metalnessMap]) if (picture) picture.anisotropy = SHARPNESS;
  if (isLit) material.lightMapNode = attribute(ROOM_LIGHT, 'vec3');
  return material;
}

export async function buildFurniture({ placed, files }: Furniture, lightIn: ReadonlyMap<string, Colour> | null): Promise<readonly THREE.InstancedMesh[]> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const groups = [...Map.groupBy(placed, ({ item }) => item.model)];
  const built = await Promise.all(
    groups.map(async ([model, group]) => {
      const { scene } = await loader.parseAsync(files.get(model)!.buffer, '');
      scene.updateMatrixWorld(true);
      const parts: THREE.InstancedMesh[] = [];
      scene.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const geometry = part.geometry as THREE.BufferGeometry;
        if (lightIn) geometry.setAttribute(ROOM_LIGHT, new THREE.InstancedBufferAttribute(new Float32Array(group.flatMap(({ item }) => lightIn.get(item.room)!)), 3));
        const mesh = new THREE.InstancedMesh(geometry, takeMaterial(part.material as THREE.MeshStandardMaterial, lightIn !== null), group.length);
        group.forEach((one, index) => mesh.setMatrixAt(index, findPlace(one).multiply(part.matrixWorld)));
        mesh.name = model;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.layers.enable(SHADOW_LAYER);
        parts.push(mesh);
      });
      return parts;
    }),
  );
  return built.flat();
}
