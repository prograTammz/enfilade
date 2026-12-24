import * as THREE from 'three/webgpu';
import { expect, test } from 'vitest';
import type { PlacedItem } from '../home-builder/items.ts';
import { layOutItemLight, lightItems } from './item-light.ts';
import { unpackColour } from './light-file.ts';
import type { Piece } from './pieces.ts';

const placeItem = (id: string, size: number): PlacedItem => ({ item: { id, room: 'room', at: [0, 0], turn: 0 }, columns: { cell: 0.01, wide: size * 100, deep: 10, spans: [], outline: [], top: 0.1 }, way: [1, 0], low: 0, supported: 1 }) as unknown as PlacedItem;

function buildSheet(columns: number, isTwoSided = false): Piece {
  const geometry = new THREE.PlaneGeometry(1, 0.1, columns, 1).rotateX(-Math.PI / 2);
  return { geometry, coarse: geometry, place: new THREE.Matrix4(), material: null, part: null, isTwoSided };
}

const tracerWith = (lightAt: (x: number, up: number) => number) => ({
  async lightPoints(places: Float32Array, facings: Float32Array) {
    return Float32Array.from(places, (_, index) => lightAt(places[index - (index % 3)]!, facings[index - (index % 3) + 1]!));
  },
});

test('every large piece gets its own stretch, and small things get none', () => {
  const layout = layOutItemLight([placeItem('sofa', 2), placeItem('apple', 0.08), placeItem('table', 1)], () => [buildSheet(1), buildSheet(2)]);
  expect([...layout.starts]).toEqual([['sofa', [0, 4]], ['table', [10, 14]]]);
  expect(layout.count).toBe(20);
});

const lightSheet = async (piece: Piece, lightAt: (x: number, up: number) => number): Promise<readonly number[]> => {
  const [placed, piecesOf] = [[placeItem('sofa', 2)], () => [piece]];
  return Array.from(await lightItems(tracerWith(lightAt), placed, piecesOf, layOutItemLight(placed, piecesOf), 64), (texel) => unpackColour(texel)[1]);
};

test('light that fades along a piece fades along its corners', async () => {
  const lights = await lightSheet(buildSheet(10), (x) => 2 + x);
  for (let corner = 1; corner < 10; corner += 1) expect(lights[corner]).toBeCloseTo(2 + (corner / 10 - 0.5), 1);
});

test('corners buried in something else take the light next to them', async () => {
  const lights = await lightSheet(buildSheet(10), (x) => (x < 0 ? 0 : 3));
  for (const light of lights) expect(light).toBeCloseTo(3, 1);
});

test('a thin sheet gets the average of its two sides', async () => {
  const lights = await lightSheet(buildSheet(4, true), (_, up) => (up > 0 ? 4 : 1));
  for (const light of lights) expect(light).toBeCloseTo(2.5, 1);
});

test('noise between neighbouring corners fades, and the edge of a shadow stays', async () => {
  const noisy = (x: number): number => (x < 0 ? 1 : 4) * (1 + Math.sin(x * 977) * 0.08);
  const lights = await lightSheet(buildSheet(80), noisy);
  const bright = lights.slice(45, 80);
  expect(Math.max(...bright) / Math.min(...bright)).toBeLessThan(1.08);
  expect(lights[37]! / 1).toBeLessThan(1.15);
  expect(lights[43]! / 4).toBeGreaterThan(0.87);
});
