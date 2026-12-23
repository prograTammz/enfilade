import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { TEXTURE_FILES } from '../rendering/texture-files.ts';
import type { Material } from '../scene-contract/home.ts';

type Kind = keyof typeof TEXTURE_FILES;

export const TEXTURES = 'textures';

export interface WantedTexture {
  readonly folder: string;
  readonly home: string;
  readonly name: string;
  readonly source: string;
  readonly licence: string;
  readonly covers: number;
  readonly most: number | null;
}

export interface TextureRecord {
  readonly name: string;
  readonly source: string;
  readonly licence: string;
  readonly originals: readonly { readonly file: string; readonly sha256: string }[];
  readonly bytes: number;
}

export interface ImportedTexture {
  readonly record: TextureRecord;
  readonly out: string;
  readonly material: Material;
}

const WORDS: Readonly<Record<Kind, readonly string[]>> = {
  colour: ['diff', 'diffuse', 'albedo', 'basecolor', 'basecolour', 'color', 'colour', 'col'],
  relief: ['normal', 'normalgl', 'nor', 'nrm'],
  roughness: ['arm', 'orm', 'rough', 'roughness'],
};
const QUALITY: Readonly<Record<Kind, number>> = { colour: 86, relief: 90, roughness: 80 };
const PLAIN: Readonly<Record<Kind, string>> = { colour: '#ffffff', relief: '#8080ff', roughness: '#ffffff' };
const PLAIN_SIZE = 16;
const PIXELS_PER_METRE = 600;
const [SMALLEST, LARGEST] = [512, 2048];

const wordsIn = (file: string): readonly string[] => file.slice(0, -extname(file).length).toLowerCase().split(/[^a-z0-9]+/);

export function findPictures(files: readonly string[]): Readonly<Partial<Record<Kind, string>>> {
  const pictures = files.filter((file) => /\.(jpe?g|png|webp|tiff?)$/i.test(file)).toSorted();
  const pick = (kind: Kind): string | undefined =>
    pictures.find((file) => {
      const words = wordsIn(file);
      return !words.includes('dx') && words.some((word) => WORDS[kind].includes(word));
    });
  const found = Object.fromEntries((Object.keys(WORDS) as Kind[]).map((kind) => [kind, pick(kind)] as const).filter(([, file]) => file));
  return found;
}

export function chooseSize(covers: number): number {
  return Math.min(Math.max(2 ** Math.round(Math.log2(covers * PIXELS_PER_METRE)), SMALLEST), LARGEST);
}

const toLine = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toCurve = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

async function averageOf(picture: Buffer, convert: (value: number) => number): Promise<readonly number[]> {
  const { data, info } = await sharp(picture).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  for (let index = 0; index < data.length; index += 1) sums[index % info.channels]! += convert(data[index]! / 255);
  return sums.map((sum) => sum / (data.length / info.channels));
}

const toHex = (colour: readonly number[]): string => `#${colour.map((part) => Math.round(toCurve(part) * 255).toString(16).padStart(2, '0')).join('')}`;

export async function importTexture({ folder, home, name, source, licence, covers, most }: WantedTexture): Promise<ImportedTexture> {
  const out = join(home, TEXTURES, name);
  if (resolve(out) === resolve(folder)) throw new Error(`${folder} would be replaced by its own smaller copy. Keep the originals somewhere else.`);
  const pictures = findPictures(await readdir(folder));
  if (Object.keys(pictures).length === 0) throw new Error(`No pictures found in ${folder}. Their names must say what they show, such as wood_diff.jpg, wood_nor_gl.jpg and wood_rough.jpg.`);
  const size = most ?? chooseSize(covers);
  const shrink = async (kind: Kind): Promise<Buffer> => {
    const file = pictures[kind];
    const largest = kind === 'roughness' ? size / 2 : size;
    const picture = file
      ? sharp(join(folder, file)).resize(largest, largest, { fit: 'inside', withoutEnlargement: true })
      : sharp({ create: { width: PLAIN_SIZE, height: PLAIN_SIZE, channels: 3, background: PLAIN[kind] } });
    return picture.removeAlpha().toColourspace('srgb').webp({ quality: QUALITY[kind], effort: 6 }).toBuffer();
  };
  const [colour, relief, roughness] = await Promise.all([shrink('colour'), shrink('relief'), shrink('roughness')]);
  const [averageColour, averageRoughness] = await Promise.all([averageOf(colour, toLine), averageOf(roughness, (value) => value)]);
  const originals = await Promise.all(Object.values(pictures).map(async (file) => ({ file, sha256: createHash('sha256').update(await readFile(join(folder, file))).digest('hex') })));
  const record: TextureRecord = { name, source, licence, originals, bytes: colour.length + relief.length + roughness.length };
  await mkdir(out, { recursive: true });
  await Promise.all([
    writeFile(join(out, TEXTURE_FILES.colour), colour),
    writeFile(join(out, TEXTURE_FILES.relief), relief),
    writeFile(join(out, TEXTURE_FILES.roughness), roughness),
    writeFile(join(out, 'source.json'), `${JSON.stringify(record, null, 2)}\n`),
  ]);
  const material: Material = {
    id: name.toLowerCase().replaceAll('_', '-').replace(/^[^a-z]+/, '') || 'surface',
    colour: toHex(averageColour),
    roughness: Number((pictures.roughness ? averageRoughness[1]! : 0.8).toFixed(2)),
    texture: { folder: `${TEXTURES}/${name}`, covers },
  };
  return { record, out, material };
}
