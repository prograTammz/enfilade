import { expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import { findWalkPieces } from '../home-builder/walk-shape.ts';
import type { Basin, Shower, ShowerScreen, Tap, Toilet } from '../scene-contract/home.ts';
import { makeBasin, makeShower, makeShowerScreen, makeTap, makeToilet } from './bathroom.ts';
import { toShape, type MadePart } from './made-shape.ts';
import { findFaults, reachOf } from './mesh-checks.ts';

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

test.each(FITTINGS)('%s is closed, smooth and as large as asked', (_, parts, size) => {
  expect(findFaults(parts, size)).toEqual([]);
});

test.each([['toilet', toilet(0.37, 0.64, 0.8), 0], ['basin', basin(0.7, 0.46, 0.55), 0.3], ['screen', screen(0.9, 2), 0]] as const)('a visitor cannot walk through a %s', (_, parts, floor) => {
  const pieces = findWalkPieces(buildColumns(toShape(parts)), floor);
  const across = pieces.flatMap(({ outline }) => outline.map(([x]) => x));
  const [low, high] = reachOf(parts, 0);
  expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan((high - low) * 0.95);
});
