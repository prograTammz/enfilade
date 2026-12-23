import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, NodeIO, type Mesh } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { readShape } from '../home-builder/model-shape.ts';
import { importModel, type Imported, type Wanted } from './import.ts';
import { countTriangles } from './triangles.ts';

const folder = await mkdtemp(join(tmpdir(), 'enfilade-import-'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

afterAll(() => rm(folder, { recursive: true }));

function addBall(model: Document, rings: number): Mesh {
  const [positions, normals, places, indices]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (let ring = 0; ring <= rings; ring += 1) {
    for (let step = 0; step <= rings; step += 1) {
      const [down, round] = [(ring / rings) * Math.PI, (step / rings) * Math.PI * 2];
      const normal = [Math.sin(down) * Math.cos(round), Math.cos(down), Math.sin(down) * Math.sin(round)];
      positions.push(...normal.map((part) => part * (0.5 + 0.02 * Math.sin(down * 9) * Math.sin(round * 9))));
      normals.push(...normal);
      places.push(step / rings, ring / rings);
      const corner = ring * (rings + 1) + step;
      if (ring < rings && step < rings) indices.push(corner, corner + 1, corner + rings + 1, corner + 1, corner + rings + 2, corner + rings + 1);
    }
  }
  const buffer = model.getRoot().listBuffers()[0] ?? model.createBuffer();
  const store = (type: 'VEC2' | 'VEC3', values: number[]) => model.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(buffer);
  const primitive = model
    .createPrimitive()
    .setIndices(model.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(buffer))
    .setAttribute('POSITION', store('VEC3', positions))
    .setAttribute('NORMAL', store('VEC3', normals))
    .setAttribute('TEXCOORD_0', store('VEC2', places));
  return model.createMesh('ball').addPrimitive(primitive);
}

async function save(name: string, build: (model: Document) => void | Promise<void>): Promise<string> {
  const model = new Document();
  await build(model);
  const file = join(folder, name);
  await writeFile(file, await io.writeBinary(model));
  return file;
}

const bring = (file: string, name: string, change: Partial<Wanted> = {}): Promise<Imported> =>
  importModel({ file, home: folder, name, source: 'https://example.com/ball', licence: 'CC0-1.0', height: null, budget: { triangles: 3000, texture: 256 }, ...change });

describe('a heavy model with a large picture', () => {
  let file: string;
  let before: Buffer;
  let imported: Imported;
  let result: Document;

  beforeAll(async () => {
    file = await save('heavy.glb', async (model) => {
      const picture = await sharp({ create: { width: 1024, height: 512, channels: 3, background: '#a05020', noise: { type: 'gaussian', mean: 128, sigma: 30 } } }).png().toBuffer();
      const colour = model.createTexture('colour').setImage(new Uint8Array(picture)).setMimeType('image/png');
      const mesh = addBall(model, 80);
      mesh.listPrimitives()[0]!.setMaterial(model.createMaterial().setBaseColorTexture(colour));
      model.createScene().addChild(model.createNode().setMesh(mesh).setTranslation([4, 1, -2]));
    });
    before = await readFile(file);
    imported = await bring(file, 'pouf');
    result = await io.read(imported.out);
  });

  test('meets the triangle budget and keeps its shape', () => {
    expect(imported.record.original.triangles).toBe(12800);
    expect(countTriangles(result)).toBeLessThanOrEqual(3000);
    expect(countTriangles(result)).toBeGreaterThan(1500);
    imported.record.size.forEach((length) => expect(length).toBeCloseTo(1.03, 1));
  });

  test('meets the texture budget without stretching the picture', () => {
    const [picture] = result.getRoot().listTextures();
    expect(picture!.getSize()).toEqual([256, 128]);
    expect(picture!.getMimeType()).toBe('image/webp');
  });

  test('stands on the floor around its own middle', () => {
    const { min, max } = getBounds(result.getRoot().listScenes()[0]!);
    expect(min[1]).toBeCloseTo(0, 2);
    expect(min[0]! + max[0]!).toBeCloseTo(0, 2);
    expect(min[2]! + max[2]!).toBeCloseTo(0, 2);
  });

  test('has the same shape when the engine reads the file itself', async () => {
    const { positions, indices } = await readShape(await readFile(imported.out));
    expect(indices.length / 3).toBe(imported.record.triangles);
    const heights = positions.filter((_, index) => index % 3 === 1);
    expect(Math.min(...heights)).toBeCloseTo(0, 2);
    expect(Math.max(...heights)).toBeCloseTo(imported.record.size[1], 2);
  });

  test('leaves the original as it was, and records where it came from', async () => {
    expect((await readFile(file)).equals(before)).toBe(true);
    const saved = JSON.parse(await readFile(join(folder, 'models/pouf.json'), 'utf8'));
    expect(saved).toEqual(imported.record);
    expect(saved).toMatchObject({ source: 'https://example.com/ball', licence: 'CC0-1.0', original: { file: 'heavy.glb' }, bytes: (await readFile(imported.out)).length });
    expect(saved.original.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  test('is the same file when imported twice', async () => {
    const again = await bring(file, 'pouf-again');
    expect((await readFile(again.out)).equals(await readFile(imported.out))).toBe(true);
  });
});

describe('real size', () => {
  test('a chair 4 m tall is imported with a warning, and its real height puts it right', async () => {
    const file = await save('tall.glb', (model) => void model.createScene().addChild(model.createNode().setMesh(addBall(model, 8)).setScale([2, 4, 2])));
    const wrong = await bring(file, 'chair');
    expect(wrong.record.size[1]).toBeCloseTo(4, 0);
    expect(wrong.warnings).toEqual([expect.stringMatching(/chair is .* looks wrong.*--height/)]);
    const right = await bring(file, 'chair', { height: 0.9 });
    expect(right.warnings).toEqual([]);
    expect(right.record.size[1]).toBeCloseTo(0.9, 3);
    expect(right.record.size[0]).toBeCloseTo(0.45, 1);
  });

  test('parts that share a shape and hang below each other keep their places', async () => {
    const file = await save('stack.glb', (model) => {
      const mesh = addBall(model, 8);
      const upper = model.createNode().setMesh(mesh).setTranslation([0, 2, 0]).setScale([0.5, 0.5, 0.5]);
      model.createScene().addChild(model.createNode().setMesh(mesh).addChild(upper));
    });
    const { record } = await bring(file, 'lamp');
    expect(record.size[1]).toBeCloseTo(0.5 + 2 + 0.25, 1);
    expect(record.triangles).toBe(record.original.triangles * 2);
  });
});

test('says so when a file holds nothing to import', async () => {
  const file = await save('empty.glb', (model) => void model.createScene());
  await expect(bring(file, 'nothing')).rejects.toThrow(/no shapes/);
});

test('refuses to replace the original with its smaller copy', async () => {
  const { out } = await bring(await save('ball.glb', (model) => void model.createScene().addChild(model.createNode().setMesh(addBall(model, 8)))), 'ball');
  await expect(bring(out, 'ball')).rejects.toThrow(/Keep the original/);
});
