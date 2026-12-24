import { expect, test } from 'vitest';
import { layOutPatches, PATCH_CELL, splitTriangle, type Corner, type LightShape } from './light-patches.ts';

const corner = (x: number, z: number): Corner => [x, 0, z, 0, 1, 0, x, z];

function shapeOf(triangles: readonly (readonly [Corner, Corner, Corner])[]): LightShape {
  return {
    positions: Float32Array.from(triangles.flatMap((all) => all.flatMap((one) => one.slice(0, 3)))),
    normals: Float32Array.from(triangles.flatMap((all) => all.flatMap((one) => one.slice(3, 6)))),
    colours: new Float32Array(triangles.length * 3),
    isTwoSided: false,
  };
}

const areaOf = ([a, b, c]: readonly [Corner, Corner, Corner]): number => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;

test('a long triangle is split until every side is short, and nothing gets lost', () => {
  const pieces = splitTriangle([corner(0, 0), corner(2, 0), corner(0, 1)], 0.3);
  for (const piece of pieces) for (let side = 0; side < 3; side += 1) expect(Math.hypot(piece[side]![0] - piece[(side + 1) % 3]![0], piece[side]![2] - piece[(side + 1) % 3]![2])).toBeLessThanOrEqual(0.3);
  expect(pieces.reduce((sum, piece) => sum + areaOf(piece), 0)).toBeCloseTo(1, 6);
  for (const piece of pieces) for (const [x, , z, , , , u, v] of piece) expect([u, v]).toEqual([x, z]);
});

test('a short triangle stays whole', () => {
  expect(splitTriangle([corner(0, 0), corner(0.1, 0), corner(0, 0.1)], 0.3)).toHaveLength(1);
});

test('triangles close together that face the same way share a patch', () => {
  const flat = shapeOf([[corner(0.01, 0.01), corner(0.05, 0.01), corner(0.01, 0.05)], [corner(0.05, 0.01), corner(0.05, 0.05), corner(0.01, 0.05)], [corner(1, 1), corner(1.05, 1), corner(1, 1.05)]]);
  const upright: LightShape = { ...flat, normals: Float32Array.from({ length: flat.normals.length }, (_, index) => (index % 3 === 0 ? 1 : 0)) };
  const { patches, count } = layOutPatches([flat, upright], 300, 100);
  expect(patches[0]![0]).toBe(patches[0]![1]);
  expect(patches[0]![2]).not.toBe(patches[0]![0]);
  expect(patches[1]![0]).not.toBe(patches[0]![0]);
  expect(count).toBe(4);
});

test('patches grow until they fit', () => {
  const spread = shapeOf(Array.from({ length: 400 }, (_, index) => [corner(index * 0.2, 0), corner(index * 0.2 + 0.01, 0), corner(index * 0.2, 0.01)] as const));
  const [wide, high] = [PATCH_CELL * 10, PATCH_CELL * 10];
  const { patches, count } = layOutPatches([spread], wide, high);
  expect(count).toBeLessThanOrEqual(100);
  expect(Math.max(...patches[0]!)).toBe(count - 1);
});

test('two triangles share the halves of a patch, and a lone one takes both', () => {
  const crowd = shapeOf(Array.from({ length: 50 }, (_, index) => [corner(index * 0.001, 0.01), corner(index * 0.001 + 0.001, 0.01), corner(index * 0.001, 0.02)] as const));
  const lonely = shapeOf([[corner(3, 3), corner(3.01, 3), corner(3, 3.01)]]);
  const { speakers, count } = layOutPatches([crowd, lonely], 300, 100);
  expect(count).toBe(2);
  expect(speakers.map((all) => [...all].filter((halves) => halves > 0))).toEqual([[1, 2], [3]]);
});
