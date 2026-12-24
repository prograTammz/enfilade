import * as THREE from 'three/webgpu';
import { color, float, int, mix, normalMap, smoothstep, texture, uv, vec2, vec3, vertexStage } from 'three/tsl';
import { OWN_MATERIALS, USUAL_WEAR, type Material } from '../scene-contract/home.ts';
import { loadPicture, type LoadFile } from './pictures.ts';
import { TEXTURE_FILES } from './texture-files.ts';
import { createWear, leanBy, type FindWear } from './wear.ts';

export type FindMaterial = (id: string) => THREE.MeshStandardNodeMaterial;

const SMALLEST_MIP = 32;
const BLOTCHES = 4;
const FAINT_TO_BOLD = [0.2, 0.5] as const;
const LEAST_ROUGH = 0.04;

async function buildMaterial({ id, colour, roughness, metal, texture: pictures, wear = USUAL_WEAR }: Material, load: LoadFile, findWear: FindWear): Promise<THREE.MeshStandardNodeMaterial> {
  const material = new THREE.MeshStandardNodeMaterial({ color: colour, roughness, metalness: metal ? 1 : 0 });
  material.name = id;
  const { stain, dullness, lean } = findWear(wear);
  if (!pictures) {
    if (wear > 0) {
      material.colorNode = color(colour).mul(stain);
      material.roughnessNode = dullness.mul(roughness).clamp(LEAST_ROUGH, 1);
    }
    return material;
  }
  const { folder, covers } = pictures;
  const [colours, relief, rough] = await Promise.all([
    loadPicture(load, `${folder}/${TEXTURE_FILES.colour}`, 'colour'),
    loadPicture(load, `${folder}/${TEXTURE_FILES.relief}`, 'data'),
    loadPicture(load, `${folder}/${TEXTURE_FILES.roughness}`, 'data'),
  ]);
  const place = uv().div(covers);
  const averageOf = (picture: THREE.Texture) => vertexStage(texture(picture, vec2(0.5)).level(int(SMALLEST_MIP))).max(0.001);
  const usual = averageOf(colours).rgb;
  const blotch = texture(colours, place).level(float(Math.max(Math.log2((colours.image as ImageBitmap).width) - BLOTCHES, 0))).rgb.div(usual);
  const apart = blotch.sub(1).abs();
  const pattern = smoothstep(...FAINT_TO_BOLD, apart.r.max(apart.g).max(apart.b));
  const evenly = usual.mul(mix(blotch, vec3(1), pattern)).max(0.001);
  const [shade, dull] = [texture(colours, place).rgb.div(evenly).mul(color(colour)), texture(rough, place).g.div(averageOf(rough).g).mul(roughness)];
  material.colorNode = wear > 0 ? shade.mul(stain) : shade;
  material.roughnessNode = (wear > 0 ? dull.mul(dullness) : dull).clamp(LEAST_ROUGH, 1);
  const bumps = texture(relief, place).rgb;
  material.normalNode = normalMap(wear > 0 ? leanBy(bumps, lean) : bumps);
  return material;
}

export async function createMaterials(materials: readonly Material[], load: LoadFile): Promise<FindMaterial> {
  const wanted = new Map([...OWN_MATERIALS, ...materials].map((material) => [material.id, material]));
  const findWear = createWear();
  const built = new Map(await Promise.all([...wanted].map(async ([id, material]) => [id, await buildMaterial(material, load, findWear)] as const)));
  return (id) => {
    const material = built.get(id);
    if (!material) throw new Error(`There is no material called "${id}".`);
    return material;
  };
}
