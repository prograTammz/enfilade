import { describe, expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import { findWalkPieces } from '../home-builder/walk-shape.ts';
import type { Basin, Shower, ShowerScreen, Tap, Toilet } from '../scene-contract/home.ts';
import { makeBasin, makeShower, makeShowerScreen, makeTap, makeToilet } from './bathroom.ts';
import { toShape, type MadePart } from './made-shape.ts';
import { countOpenEdges, findCoarsestCurve, volumeOf } from './mesh-checks.ts';

const PIXEL_FROM_HALF_A_METRE = 0.00065;
const basin = (width: number, depth: number, tall: number): readonly MadePart[] => makeBasin({ kind: 'basin', width, depth, tall, material: 'ceramic', cabinet: 'wood', metal: 'steel' } satisfies Basin);
const toilet = (width: number, depth: number, tall: number): readonly MadePart[] => makeToilet({ kind: 'toilet', width, depth, tall, material: 'ceramic', metal: 'steel' } satisfies Toilet);
const tap = (tall: number, reach: number): readonly MadePart[] => makeTap({ kind: 'tap', tall, reach, material: 'steel' } satisfies Tap);
const shower = (tall: number, reach: number): readonly MadePart[] => makeShower({ kind: 'shower', tall, reach, material: 'steel' } satisfies Shower);
const screen = (width: number, tall: number): readonly MadePart[] => makeShowerScreen({ kind: 'shower-screen', width, tall, material: 'glass', metal: 'steel' } satisfies ShowerScreen);

const FITTINGS: readonly (readonly [name: string, parts: readonly MadePart[], size: readonly (number | null)[]])[] = [
  ['the smallest basin', basin(0.35, 0.3, 0.13), [0.35, 0.13, 0.3]],
  ['a usual basin', basin(0.7, 0.46, 0.55), [0.7, 0.55, 0.46]],
  ['the largest basin', basin(1.6, 0.7, 1), [1.6, 1, 0.7]],
  ['the smallest toilet', toilet(0.33, 0.55, 0.7), [null, 0.7, 0.55]],
  ['a usual toilet', toilet(0.37, 0.64, 0.8), [0.37, 0.8, 0.64]],
  ['the largest toilet', toilet(0.45, 0.8, 1.1), [null, 1.1, 0.8]],
  ['the smallest tap', tap(0.12, 0.09), [null, 0.12, null]],
  ['a usual tap', tap(0.17, 0.13), [null, 0.17, null]],
  ['the largest tap', tap(0.4, 0.25), [null, 0.4, null]],
  ['the smallest shower', shower(0.6, 0.25), [null, 0.6, 0.35]],
  ['a usual shower', shower(1.1, 0.4), [null, 1.1, 0.525]],
  ['the largest shower', shower(1.6, 0.6), [null, 1.6, 0.725]],
  ['the smallest screen', screen(0.3, 1), [0.3, 1, null]],
  ['a usual screen', screen(0.9, 2), [0.9, 2, null]],
];

const reachOf = (parts: readonly MadePart[], axis: number): readonly [number, number] => {
  const along = parts.flatMap(({ positions }) => positions.filter((_, index) => index % 3 === axis));
  return [along.reduce((least, metres) => Math.min(least, metres)), along.reduce((most, metres) => Math.max(most, metres))];
};

describe.each(FITTINGS)('%s', (name, parts, size) => {
  test('stands at zero, centred, and is as large as asked', () => {
    size.forEach((wanted, axis) => {
      if (wanted === null) return;
      const [low, high] = reachOf(parts, axis);
      expect(Math.abs(high - low - wanted), `axis ${axis}: ${low} to ${high}`).toBeLessThan(0.0045);
      expect(Math.abs(low - (axis === 1 ? 0 : -wanted / 2)), `axis ${axis} starts at ${low}`).toBeLessThan(0.003);
    });
  });

  test('is made of closed parts that face outwards', () => {
    const pane = parts.filter(({ look, material }) => look === undefined && material === 'glass' || look === 'glass');
    for (const group of [...parts.filter((part) => !pane.includes(part)).map((part) => [part]), ...(pane.length > 0 ? [pane] : [])]) {
      expect(countOpenEdges(group)).toBe(0);
      expect(group.reduce((sum, part) => sum + volumeOf(part), 0)).toBeGreaterThan(0);
    }
  });

  test('has curves that are smooth from 50 cm away', () => {
    parts.forEach((part, index) => expect(findCoarsestCurve(part), `${name}, part ${index}`).toBeLessThan(PIXEL_FROM_HALF_A_METRE));
  });
});

test.each([['toilet', toilet(0.37, 0.64, 0.8), 0], ['basin', basin(0.7, 0.46, 0.55), 0.3], ['screen', screen(0.9, 2), 0]] as const)('a visitor cannot walk through a %s', (_, parts, floor) => {
  const pieces = findWalkPieces(buildColumns(toShape(parts)), floor);
  const across = pieces.flatMap(({ outline }) => outline.map(([x]) => x));
  const [low, high] = reachOf(parts, 0);
  expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan((high - low) * 0.95);
});
