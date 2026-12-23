import * as THREE from 'three/webgpu';
import { OWN_MATERIALS, type Material } from '../scene-contract/home.ts';

export type FindMaterial = (id: string) => THREE.MeshStandardNodeMaterial;

function buildMaterial({ id, colour, roughness }: Material): THREE.MeshStandardNodeMaterial {
  const material = new THREE.MeshStandardNodeMaterial({ color: colour, roughness, metalness: 0 });
  material.name = id;
  return material;
}

export function createMaterials(materials: readonly Material[]): FindMaterial {
  const built = new Map([...OWN_MATERIALS, ...materials].map((material) => [material.id, buildMaterial(material)]));
  return (id) => {
    const material = built.get(id);
    if (!material) throw new Error(`There is no material called "${id}".`);
    return material;
  };
}
