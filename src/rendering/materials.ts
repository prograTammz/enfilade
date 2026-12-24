import * as THREE from 'three/webgpu';
import { color, int, normalMap, texture, uv, vec2, vertexStage } from 'three/tsl';
import { OWN_MATERIALS, type Material } from '../scene-contract/home.ts';
import { loadPicture, type LoadFile } from './pictures.ts';
import { createPlainLight } from './plain-light.ts';
import { TEXTURE_FILES } from './texture-files.ts';

export type FindMaterial = (id: string) => THREE.MeshStandardNodeMaterial;

const SMALLEST_MIP = 32;

async function buildMaterial({ id, colour, roughness, metal, texture: pictures }: Material, load: LoadFile): Promise<THREE.MeshStandardNodeMaterial> {
  const material = new THREE.MeshStandardNodeMaterial({ color: colour, roughness, metalness: metal ? 1 : 0 });
  material.name = id;
  if (!pictures) return material;
  const { folder, covers } = pictures;
  const [colours, relief, rough] = await Promise.all([
    loadPicture(load, `${folder}/${TEXTURE_FILES.colour}`, 'colour'),
    loadPicture(load, `${folder}/${TEXTURE_FILES.relief}`, 'data'),
    loadPicture(load, `${folder}/${TEXTURE_FILES.roughness}`, 'data'),
  ]);
  const place = uv().div(covers);
  const averageOf = (picture: THREE.Texture) => vertexStage(texture(picture, vec2(0.5)).level(int(SMALLEST_MIP))).max(0.001);
  material.colorNode = texture(colours, place).rgb.div(averageOf(colours).rgb).mul(color(colour));
  material.roughnessNode = texture(rough, place).g.div(averageOf(rough).g).mul(roughness).clamp(0.04, 1);
  material.normalNode = normalMap(texture(relief, place));
  return material;
}

export async function createMaterials(materials: readonly Material[], load: LoadFile, light: THREE.Texture | null): Promise<FindMaterial> {
  const wanted = new Map([...OWN_MATERIALS, ...materials].map((material) => [material.id, material]));
  const built = new Map(await Promise.all([...wanted].map(async ([id, material]) => [id, await buildMaterial(material, load)] as const)));
  const shine = light ? texture(light, uv(1)) : createPlainLight();
  for (const material of built.values()) material.lightMapNode = shine;
  return (id) => {
    const material = built.get(id);
    if (!material) throw new Error(`There is no material called "${id}".`);
    return material;
  };
}
