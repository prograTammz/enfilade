import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Document, NodeIO, type Material as Paint } from '@gltf-transform/core';
import { EXTTextureWebP, KHRMaterialsSheen, KHRTextureTransform } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { buildHome } from '../src/home-builder/build-home.ts';
import { toFlat } from '../src/home-builder/surface.ts';
import { openPieces } from '../src/rendering/pieces.ts';
import { findPlace } from '../src/rendering/pieces.ts';
import { TEXTURE_FILES } from '../src/rendering/texture-files.ts';
import { loadFurniture } from '../src/runtime/load-furniture.ts';
import { checkHome } from '../src/scene-contract/check-home.ts';
import { OWN_MATERIALS } from '../src/scene-contract/home.ts';

const [folder, room, out] = [process.argv[2] ?? 'homes/apartment', process.argv[3] ?? 'living', process.argv[4] ?? 'compare/shared'];
const { home: whole } = checkHome(await readFile(join(folder, 'home.json'), 'utf8'));
const home = whole!;
const furniture = await loadFurniture(home, async (path) => new Blob([await readFile(join(folder, path))]), () => {});
const document = new Document();
const buffer = document.createBuffer();
const [webp, moved, sheen] = [document.createExtension(EXTTextureWebP).setRequired(true), document.createExtension(KHRTextureTransform).setRequired(true), document.createExtension(KHRMaterialsSheen)];
const scene = document.createScene(room);
const finishes = new Map([...OWN_MATERIALS, ...home.materials].map((material) => [material.id, material]));
const paints = new Map<string, Promise<Paint>>();

const toLinear = (part: number): number => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
const parseColour = (colour: string): readonly number[] => [1, 3, 5].map((at) => toLinear(parseInt(colour.slice(at, at + 2), 16) / 255));

const toByte = (part: number): number => Math.round(255 * (part <= 0.0031308 ? part * 12.92 : 1.055 * Math.min(part, 1) ** (1 / 2.4) - 0.055));

async function averageOf(file: string, isColour: boolean): Promise<readonly number[]> {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  for (let at = 0; at < data.length; at += info.channels) for (let channel = 0; channel < 3; channel += 1) sums[channel]! += isColour ? toLinear(data[at + Math.min(channel, info.channels - 1)]! / 255) : data[at + Math.min(channel, info.channels - 1)]! / 255;
  return sums.map((sum) => sum / (data.length / info.channels));
}

async function tint(file: string, wanted: readonly number[]): Promise<Buffer> {
  const usual = await averageOf(file, true);
  const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  for (let at = 0; at < data.length; at += 1) data[at] = toByte((toLinear(data[at]! / 255) * wanted[at % info.channels]!) / usual[at % info.channels]!);
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).webp({ quality: 88 }).toBuffer();
}

async function createPaint(id: string, look: string): Promise<Paint> {
  const { colour, roughness, metal, texture } = finishes.get(id)!;
  const paint = document.createMaterial(`${id}${look ? ` ${look}` : ''}`).setMetallicFactor(metal ? 1 : 0).setRoughnessFactor(roughness);
  const base = parseColour(colour);
  paint.setBaseColorFactor([base[0]!, base[1]!, base[2]!, look === 'sheer' ? 0.75 : look === 'glass' ? 0.08 : 1]);
  if (look === 'sheer') paint.setDoubleSided(true);
  if (look === 'sheer' || look === 'glass') paint.setAlphaMode('BLEND');
  if (look === 'cloth') paint.setExtension('KHR_materials_sheen', sheen.createSheen().setSheenColorFactor([base[0]! * 0.4, base[1]! * 0.4, base[2]! * 0.4]).setSheenRoughnessFactor(0.6));
  if (!texture) return paint;
  const load = async (name: string) => document.createTexture(`${id} ${name}`).setImage(await readFile(join(folder, texture.folder, name))).setMimeType('image/webp');
  const colours = document.createTexture(`${id} tinted`).setImage(await tint(join(folder, texture.folder, TEXTURE_FILES.colour), base)).setMimeType('image/webp');
  const [relief, rough, dull] = [await load(TEXTURE_FILES.relief), await load(TEXTURE_FILES.roughness), await averageOf(join(folder, texture.folder, TEXTURE_FILES.roughness), false)];
  paint.setBaseColorTexture(colours).setNormalTexture(relief).setMetallicRoughnessTexture(rough);
  paint.setBaseColorFactor([1, 1, 1, paint.getAlpha()]).setRoughnessFactor(Math.min(roughness / dull[1]!, 1));
  for (const info of [paint.getBaseColorTextureInfo()!, paint.getNormalTextureInfo()!, paint.getMetallicRoughnessTextureInfo()!]) info.setExtension('KHR_texture_transform', moved.createTransform().setScale([1 / texture.covers, 1 / texture.covers]));
  return paint;
}

const findPaint = (id: string, look = ''): Promise<Paint> => {
  const key = `${id} ${look}`;
  if (!paints.has(key)) paints.set(key, createPaint(id, look));
  return paints.get(key)!;
};

async function add(name: string, paint: Paint, values: { readonly position: ArrayLike<number>; readonly normal: ArrayLike<number>; readonly uv: ArrayLike<number>; readonly colour?: ArrayLike<number>; readonly indices?: ArrayLike<number> }, matrix?: readonly number[]): Promise<void> {
  const write = (type: 'VEC3' | 'VEC2', list: ArrayLike<number>) => document.createAccessor().setType(type).setArray(Float32Array.from(list)).setBuffer(buffer);
  const faces = document.createPrimitive().setMaterial(paint).setAttribute('POSITION', write('VEC3', values.position)).setAttribute('NORMAL', write('VEC3', values.normal)).setAttribute('TEXCOORD_0', write('VEC2', values.uv));
  if (values.colour) faces.setAttribute('COLOR_0', write('VEC3', values.colour));
  if (values.indices) faces.setIndices(document.createAccessor().setType('SCALAR').setArray(Uint32Array.from(values.indices)).setBuffer(buffer));
  const node = document.createNode(name).setMesh(document.createMesh(name).addPrimitive(faces));
  if (matrix) node.setMatrix([...matrix] as Parameters<typeof node.setMatrix>[0]);
  scene.addChild(node);
}

const building = buildHome(home);
const walls = [...building.surfaces.filter((surface) => surface.room === room || surface.part === 'outside'), ...building.leaves.flatMap(({ front, back }) => [front, back]).filter((surface) => surface.room === room)];
for (const surface of walls) await add(`${surface.part} ${surface.id}`, await findPaint(surface.finish), { position: surface.corners.flat(), normal: surface.corners.flatMap(() => surface.frame.normal), uv: surface.corners.flatMap((corner) => toFlat(surface.frame, corner)) });

const piecesOf = await openPieces({ ...furniture, files: new Map() });
const models: { readonly name: string; readonly model: string; readonly matrix: readonly number[] }[] = [];
for (const placed of furniture.placed.filter(({ item }) => item.room === room)) {
  const matrix = findPlace(placed).elements;
  if (placed.item.model !== undefined) models.push({ name: placed.item.id, model: placed.item.model, matrix });
  else for (const { coarse, part } of piecesOf(placed)) {
    if (part!.look === 'print') continue;
    const list = (key: string): ArrayLike<number> => coarse.getAttribute(key).array;
    const look = part!.glow ?? part!.look ?? part!.feel ?? '';
    await add(`${placed.item.id} ${look}`.trim(), await findPaint(part!.material, look), { position: list('position'), normal: list('normal'), uv: list('uv'), indices: coarse.getIndex()!.array, ...(part!.colours ? { colour: part!.colours } : {}) }, matrix);
  }
}

await mkdir(out, { recursive: true });
webp.setRequired(true);
const file = await new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsSheen, KHRTextureTransform]).writeBinary(document);
await writeFile(join(out, 'room.glb'), file);
const { outline, height } = home.rooms.find(({ id }) => id === room)!;
await writeFile(join(out, 'scene.json'), JSON.stringify({ outline, height, models, windows: home.openings.filter(({ kind, wall }) => kind === 'window' && wall[0] === room), lamps: home.lamps.filter(({ switch: name }) => name === 'reading'), times: home.times }, null, 1));
console.log(`${out}/room.glb ${(file.length / 1e6).toFixed(1)} MB, ${walls.length} surfaces, ${models.length} models`);
