import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { reachOf } from '../home-builder/joints.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Cabinets, Home, Item } from '../scene-contract/home.ts';
import { makeBoard } from './board.ts';
import { makeCabinets } from './cabinets.ts';
import type { MadePart } from './made-shape.ts';

const kitchen = JSON.parse(readFileSync('homes/fixtures/kitchen/home.json', 'utf8')) as Home;
const row = (id: string): Item => kitchen.items.find((item) => item.id === id)!;
const cabinetsOf = (id: string): Cabinets => row(id).make as Cabinets;
const sizeOf = (parts: readonly MadePart[], axis: number): readonly [number, number] => {
  const all = parts.flatMap(({ positions }) => positions.filter((_, index) => index % 3 === axis));
  return [Math.min(...all), Math.max(...all)];
};
const jointsOf = (parts: readonly MadePart[]) => [...new Map(parts.flatMap(({ joint }) => (joint ? [[joint.id, joint] as const] : []))).values()];

const change = (id: string, units: Cabinets['units']): readonly string[] => {
  const items = kitchen.items.map((item) => (item.id === id ? { ...item, make: { ...cabinetsOf(id), units } } : item));
  return checkHome(JSON.stringify({ ...kitchen, items })).problems.map(({ problem, fix }) => `${problem} ${fix}`);
};

test('a row is as wide, deep and high as the spec says', () => {
  const parts = makeCabinets(cabinetsOf('low-row'), 'low-row').filter(({ material }) => material !== 'iron');
  expect(sizeOf(parts, 0)).toEqual([expect.closeTo(-1.15, 2), expect.closeTo(1.15, 2)]);
  expect(sizeOf(parts, 1)).toEqual([expect.closeTo(0.1, 2), expect.closeTo(0.86, 2)]);
  expect(sizeOf(parts, 2)).toEqual([expect.closeTo(-0.3, 5), expect.closeTo(0.3, 5)]);
});

test('every door and drawer moves on its own, and a gap stays empty', () => {
  expect(jointsOf(makeCabinets(cabinetsOf('low-row'), 'low-row')).map(({ id }) => id)).toEqual(['low-row/1', 'low-row/2-1', 'low-row/2-2', 'low-row/2-3', 'low-row/3', 'low-row/4']);
  expect(jointsOf(makeCabinets(cabinetsOf('high-row'), 'high-row')).map(({ id }) => id)).toEqual(['high-row/1-left', 'high-row/1-right', 'high-row/3']);
  const inGap = makeCabinets(cabinetsOf('high-row'), 'high-row').flatMap(({ positions }) => positions.filter((x, index) => index % 3 === 0 && x > -0.33 && x < 0.33));
  expect(inGap).toEqual([]);
});

test('doors swing and drawers slide out of the row, away from the wall', () => {
  const placed = { item: row('low-row'), low: 0, way: wayOf(0) };
  for (const joint of jointsOf(makeCabinets(cabinetsOf('low-row'), 'low-row'))) {
    const [shut, open] = [0, 1].map((share) => reachOf({ joint, placed }, share)) as [ReturnType<typeof reachOf>, ReturnType<typeof reachOf>];
    const front = (reach: typeof shut): number => Math.max(...reach.outline.map(([, z]) => z));
    expect(front(open), joint.id).toBeGreaterThan(front(shut) + 0.2);
    expect(Math.min(...open.outline.map(([, z]) => z)), joint.id).toBeGreaterThan(0.5);
  }
});

test('a panel may be made of something else than its frame', () => {
  const parts = makeCabinets({ ...cabinetsOf('low-row'), panel: 'paint' }, 'low-row');
  expect(parts.filter(({ material }) => material === 'paint').map(({ joint }) => joint?.id)).toEqual(['low-row/1', 'low-row/2-1', 'low-row/2-2', 'low-row/2-3', 'low-row/3', 'low-row/4']);
});

test('grain runs up the panels, and no two panels show the same piece of wood', () => {
  const panels = makeCabinets({ ...cabinetsOf('low-row'), panel: 'paint' }, 'low-row').filter(({ material }) => material === 'paint');
  const places = panels.map(({ positions, places: [across, along] }) => [across! - positions[0]!, along! - positions[1]!].map((part) => part.toFixed(3)).join());
  expect(new Set(places).size).toBe(panels.length);
  for (const { positions, normals, places: own } of panels) {
    const corners = Array.from({ length: positions.length / 3 }, (_, index) => ({ y: positions[index * 3 + 1]!, along: own[index * 2 + 1]!, facing: normals[index * 3 + 2]! })).filter(({ facing }) => facing > 0.9);
    const [first] = corners;
    for (const { y, along } of corners) expect(along - first!.along).toBeCloseTo(y - first!.y, 5);
  }
});

test('all corners have a facing of length one and a place in the picture', () => {
  for (const { positions, normals, places, indices } of makeCabinets(cabinetsOf('high-row'), 'high-row')) {
    expect(normals).toHaveLength(positions.length);
    expect(places).toHaveLength((positions.length / 3) * 2);
    expect(Math.max(...indices)).toBeLessThan(positions.length / 3);
    for (let first = 0; first < normals.length; first += 3) expect(normals.slice(first, first + 3).reduce((sum, part) => sum + part * part, 0)).toBeCloseTo(1, 5);
  }
});

test('a hole in a board goes all the way through', () => {
  const { positions, indices } = makeBoard(row('worktop').make as Parameters<typeof makeBoard>[0])[0]!;
  const covers = indices.filter((_, index) => index % 3 === 0).some((_, triangle) => {
    const corners = [0, 1, 2].map((step) => indices[triangle * 3 + step]! * 3).map((at) => [positions[at]!, positions[at + 2]!] as const);
    const signs = corners.map(([x, z], index) => {
      const [nextX, nextZ] = corners[(index + 1) % 3]!;
      return (nextX - x) * (0.01 - z) - (nextZ - z) * (0.2 - x);
    });
    return signs.every((sign) => sign > 1e-9) || signs.every((sign) => sign < -1e-9);
  });
  expect(covers).toBe(false);
});

test('the made-up kitchen has no problems', () => {
  expect(checkHome(JSON.stringify(kitchen)).problems).toEqual([]);
});

test('a cabinet that cannot be built says by how many centimetres, or what is missing', () => {
  expect(change('low-row', [{ width: 0.9, drawers: [0.2, 0.28, 0.3] }]).join()).toContain('2 cm more than the 76 cm of its front. Make the last drawer 28 cm high');
  expect(change('low-row', [{ width: 0.5, doors: 1 }]).join()).toContain('Add "hinge": "left" or "right"');
  expect(change('low-row', [{ width: 0.5, doors: 1, hinge: 'left', drawers: [0.76] }]).join()).toContain('It has "doors" and "drawers"');
  expect(change('low-row', [{ width: 0.2, doors: 2 }]).join()).toContain('too narrow for two doors');
  expect(change('low-row', [{ width: 5 }]).join()).toContain('In "units", number 1: "width" is 5');
});
