import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, test } from 'vitest';
import { chooseSize, findPictures, importTexture, type ImportedTexture } from './import-texture.ts';

const base = await mkdtemp(join(tmpdir(), 'enfilade-texture-'));
afterAll(() => rm(base, { recursive: true }));

async function prepare(name: string, pictures: Readonly<Record<string, string>>): Promise<string> {
  const folder = join(base, name);
  await mkdir(folder, { recursive: true });
  for (const [file, background] of Object.entries(pictures)) {
    const picture = await sharp({ create: { width: 1500, height: 1500, channels: 3, background } }).png().toBuffer();
    await writeFile(join(folder, file), picture);
  }
  return folder;
}

const bring = (folder: string, name: string, covers = 2): Promise<ImportedTexture> =>
  importTexture({ folder, home: base, name, source: 'https://example.com/wood', licence: 'CC0-1.0', covers, most: null });

describe('finding the pictures of a texture', () => {
  test.each([
    ['Poly Haven', ['oak_arm_2k.jpg', 'oak_diff_2k.jpg', 'oak_nor_dx_2k.jpg', 'oak_nor_gl_2k.jpg'], { colour: 'oak_diff_2k.jpg', relief: 'oak_nor_gl_2k.jpg', roughness: 'oak_arm_2k.jpg' }],
    ['ambientCG', ['Wood049_2K-JPG_Color.jpg', 'Wood049_2K-JPG_NormalDX.jpg', 'Wood049_2K-JPG_NormalGL.jpg', 'Wood049_2K-JPG_Roughness.jpg', 'Wood049.png'], { colour: 'Wood049_2K-JPG_Color.jpg', relief: 'Wood049_2K-JPG_NormalGL.jpg', roughness: 'Wood049_2K-JPG_Roughness.jpg' }],
    ['a set without colours', ['wall_nor_gl.png', 'wall_rough.png', 'notes.txt'], { relief: 'wall_nor_gl.png', roughness: 'wall_rough.png' }],
    ['a name that only looks like a kind', ['armchair_diff.jpg', 'normandy.jpg'], { colour: 'armchair_diff.jpg' }],
  ])('knows the file names of %s', (_name, files, expected) => {
    expect(findPictures(files)).toEqual(expected);
  });
});

test.each([[3.4, 2048], [2, 1024], [1.27, 1024], [0.27, 512], [12, 2048]])('a picture that covers %s m is kept %s pixels wide', (covers, pixels) => {
  expect(chooseSize(covers)).toBe(pixels);
});

test('gives a material that is ready to use, with the true average colour and roughness', async () => {
  const folder = await prepare('wood', { 'wood_diff.png': '#94714e', 'wood_nor_gl.png': '#8080ff', 'wood_arm.png': '#ff5a00' });
  const { material, out, record } = await bring(folder, 'Red_Oak');
  expect(material).toMatchObject({ id: 'red-oak', texture: { folder: 'textures/Red_Oak', covers: 2 } });
  const parts = [1, 3, 5].map((at) => Number.parseInt(material.colour.slice(at, at + 2), 16));
  [0x94, 0x71, 0x4e].forEach((part, channel) => expect(Math.abs(parts[channel]! - part)).toBeLessThanOrEqual(3));
  expect(material.roughness).toBeCloseTo(0x5a / 255, 1);
  expect((await sharp(join(out, 'colour.webp')).metadata()).width).toBe(1024);
  expect((await sharp(join(out, 'roughness.webp')).metadata()).width).toBe(512);
  expect(JSON.parse(await readFile(join(out, 'source.json'), 'utf8'))).toEqual(record);
  expect(record).toMatchObject({ source: 'https://example.com/wood', licence: 'CC0-1.0' });
  expect(record.originals.map(({ file }) => file)).toEqual(['wood_diff.png', 'wood_nor_gl.png', 'wood_arm.png']);
});

test('fills in what is missing with something plain', async () => {
  const { material, out } = await bring(await prepare('wall', { 'wall_nor_gl.png': '#8080ff' }), 'wall-paint');
  expect(material).toMatchObject({ colour: '#ffffff', roughness: 0.8 });
  expect((await sharp(join(out, 'colour.webp')).metadata()).width).toBe(16);
});

test('explains how to name the pictures when it finds none', async () => {
  await expect(bring(await prepare('photos', { 'holiday.png': '#ffffff' }), 'photos')).rejects.toThrow(/wood_diff.jpg/);
});
