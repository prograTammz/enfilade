import { expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import { buildHome } from './build-home.ts';
import { findDaySources, findShut } from './windows.ts';

const curtain = (id: string, z: number, stays: 'left' | 'right') => ({ id, room: 'room', at: [0.06, z], turn: -90, make: { kind: 'curtain', width: 0.4, height: 2.5, material: 'plaster', rail: 'trim', closes: { to: 1.2, stays, lets: 0.25 } } });
const window = (id: string, at: number) => ({ id, kind: 'window', wall: ['room', 3], at, width: 1.6, height: 2, sill: 0.3 });

function open(items: readonly object[]) {
  const { home, problems } = checkHome(JSON.stringify({ format: 1, rooms: [{ id: 'room', outline: [[0, 0], [5, 0], [5, 6], [0, 6]], height: 2.7, floor: 'plaster' }], openings: [window('south', 0.8), window('north', 3.6)], items }));
  expect(problems).toEqual([]);
  return findDaySources(home!.rooms, home!.items, buildHome(home!));
}

test('windows without closing curtains share one light', () => {
  expect(open([]).map(({ windows, covers }) => [windows, covers.length])).toEqual([[['south', 'north'], 0]]);
});

test('a window with closing curtains gets a light of its own', () => {
  const sources = open([curtain('a', 0.6, 'right'), curtain('b', 2.6, 'left')]);
  expect(sources.map(({ windows, covers }) => [windows, covers.map((cover) => cover.curtain)])).toEqual([[['south'], []], [['north'], ['a', 'b']]]);
});

test('a pair of curtains shuts a window half by half', () => {
  const pair = open([curtain('a', 0.6, 'right'), curtain('b', 2.6, 'left')])[1]!;
  expect(findShut(pair, () => 0)).toBe(0);
  expect(findShut(pair, (id) => (id === 'a' ? 1 : 0))).toBeCloseTo(0.5, 5);
  expect(findShut(pair, () => 1)).toBeCloseTo(1, 5);
  const steps = [0, 0.25, 0.5, 0.75, 1].map((share) => findShut(pair, () => share));
  expect(steps).toEqual(steps.toSorted((a, b) => a - b));
});
