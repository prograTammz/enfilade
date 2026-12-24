import { expect, test } from 'vitest';
import { splitLongEdges } from './split.ts';

const TOP = { positions: [0, 0, 0, 1.8, 0, 0, 1.8, 0, 0.9, 0, 0, 0.9], indices: [0, 2, 1, 0, 3, 2] };

function follow(positions: readonly number[], parents: readonly (readonly [number, number])[]): readonly (readonly [number, number, number])[] {
  const places = Array.from({ length: positions.length / 3 }, (_, corner): readonly [number, number, number] => [positions[corner * 3]!, positions[corner * 3 + 1]!, positions[corner * 3 + 2]!]);
  for (const [a, b] of parents) places.push([0, 1, 2].map((axis) => (places[a]![axis]! + places[b]![axis]!) / 2) as [number, number, number]);
  return places;
}

test('a large flat part gets short edges, keeps its area and faces the same way', () => {
  const { indices, parents } = splitLongEdges(TOP.positions, TOP.indices, 0.15);
  const places = follow(TOP.positions, parents);
  let area = 0;
  for (let first = 0; first < indices.length; first += 3) {
    const [a, b, c] = [0, 1, 2].map((step) => places[indices[first + step]!]!) as unknown as readonly [readonly number[], readonly number[], readonly number[]];
    for (const [from, to] of [[a, b], [b, c], [c, a]] as const) expect(Math.hypot(from[0]! - to[0]!, from[2]! - to[2]!)).toBeLessThanOrEqual(0.15);
    const facing = (b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!);
    expect(facing).toBeGreaterThan(0);
    area += facing / 2;
  }
  expect(area).toBeCloseTo(1.62, 6);
});

test('no edge ends in the middle of another one', () => {
  const { indices, parents } = splitLongEdges(TOP.positions, TOP.indices, 0.15);
  const places = follow(TOP.positions, parents);
  const uses = new Map<string, number>();
  for (let first = 0; first < indices.length; first += 3) for (let side = 0; side < 3; side += 1) {
    const key = [indices[first + side]!, indices[first + ((side + 1) % 3)]!].toSorted((a, b) => a - b).join();
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  for (const [key, count] of uses) {
    const [a, b] = key.split(',').map((corner) => places[Number(corner)]!) as unknown as readonly [readonly number[], readonly number[]];
    const isOutside = [[0, 0], [0, 1.8], [2, 0], [2, 0.9]].some(([axis, edge]) => a[axis!] === edge && b[axis!] === edge);
    expect(count).toBe(isOutside ? 1 : 2);
  }
});

test('a fine part stays as it is', () => {
  expect(splitLongEdges(TOP.positions, TOP.indices, 3)).toEqual({ indices: TOP.indices, parents: [] });
});
