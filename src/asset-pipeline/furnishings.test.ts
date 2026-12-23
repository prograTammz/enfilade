import { expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import { findWalkPieces } from '../home-builder/walk-shape.ts';
import type { FloorLamp, GlassTable, Mirror } from '../scene-contract/home.ts';
import { makeFloorLamp, makeGlassTable, makeMirror } from './furnishings.ts';
import { toShape, type MadePart } from './made-shape.ts';
import { findFaults, reachOf } from './mesh-checks.ts';

const table = (width: number, depth: number, tall: number): readonly MadePart[] => makeGlassTable({ kind: 'glass-table', width, depth, tall, material: 'glass', frame: 'steel' } satisfies GlassTable);
const lamp = (tall: number, wide: number): readonly MadePart[] => makeFloorLamp({ kind: 'floor-lamp', tall, wide, material: 'steel', shade: 'linen' } satisfies FloorLamp);
const mirror = (width: number, tall: number): readonly MadePart[] => makeMirror({ kind: 'mirror', width, tall, material: 'silver', frame: 'oak' } satisfies Mirror);

test.each([
  ['the smallest glass table', table(0.3, 0.3, 0.25), [0.3, 0.25, 0.3]],
  ['a usual glass table', table(1.1, 0.6, 0.4), [1.1, 0.4, 0.6]],
  ['the largest glass table', table(3, 1.5, 0.8), [3, 0.8, 1.5]],
  ['the smallest floor lamp', lamp(0.8, 0.2), [null, 0.8, null]],
  ['a usual floor lamp', lamp(1.6, 0.42), [0.42, 1.6, 0.42]],
  ['the largest floor lamp', lamp(2.2, 0.7), [0.7, 2.2, 0.7]],
  ['the smallest mirror', mirror(0.2, 0.2), [0.2, 0.2, 0.026]],
  ['a tall mirror', mirror(0.9, 1.9), [0.9, 1.9, 0.026]],
] as const)('%s is closed, smooth and as large as asked', (_, parts, size) => {
  expect(findFaults(parts, size)).toEqual([]);
});

test('a visitor bumps into a glass table over its whole width', () => {
  const parts = table(1.1, 0.6, 0.4);
  const across = findWalkPieces(buildColumns(toShape(parts))).flatMap(({ outline }) => outline.map(([x]) => x));
  expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(1.05);
});

test('faults are found', () => {
  const box = { ...table(1, 1, 0.4)[2]! };
  const [low, high] = reachOf([box], 1);
  expect(findFaults([box], [null, high - low, null])).toEqual([expect.stringMatching(/along axis 1/)]);
  expect(findFaults([{ ...box, indices: box.indices.toReversed() }], [])).toEqual([expect.stringMatching(/inside out/)]);
  expect(findFaults([{ ...box, indices: box.indices.slice(3) }], [])).toEqual([expect.stringMatching(/open edges/)]);
});
