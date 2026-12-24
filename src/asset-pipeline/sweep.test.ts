import { describe, expect, test } from 'vitest';
import type { Flat, Frame } from '../home-builder/surface.ts';
import { countOpenEdges, reachOf, volumeOf } from './mesh-checks.ts';
import { softenLine, standIn, sweep, type Stop } from './sweep.ts';

const SQUARE: readonly Flat[] = [[0, 0], [0.1, 0], [0.1, 0.02], [0, 0.02], [0, 0]];
const straight = (length: number): readonly Stop[] => [0, length].map((x) => ({ at: [x, 0, 0], side: [0, 1, 0], out: [0, 0, 1] }));
const AROUND: readonly Stop[] = ([[0, 0, 1, 1], [2, 0, -1, 1], [2, 1, -1, -1], [0, 1, 1, -1]] as const).map(([x, y, sideX, sideY]) => ({ at: [x, y, 0], side: [sideX, sideY, 0], out: [0, 0, 1] }));

describe('a profile swept along a line', () => {
  test('is a closed bar of the right size', () => {
    const bar = sweep('oak', straight(3), softenLine(SQUARE, 0));
    expect(countOpenEdges([bar])).toBe(0);
    expect(volumeOf(bar)).toBeCloseTo(3 * 0.1 * 0.02, 6);
  });

  test('meets itself in the corners of a frame', () => {
    const frame = sweep('oak', AROUND, softenLine(SQUARE, 0), true);
    expect(countOpenEdges([frame])).toBe(0);
    expect(volumeOf(frame)).toBeCloseTo((2 * 1 - 1.8 * 0.8) * 0.02, 6);
  });

  test('stands the same way in a mirrored wall', () => {
    const wall: Frame = { origin: [5, 1, 2], across: [0, 0, 1], up: [0, 1, 0], normal: [1, 0, 0] };
    const bar = standIn(sweep('oak', straight(3), softenLine(SQUARE, 0.004)), wall);
    expect(volumeOf(bar)).toBeGreaterThan(0);
    expect([0, 1, 2].map((axis) => reachOf([bar], axis).map((metres) => Number(metres.toFixed(4))))).toEqual([[5, 5.02], [1, 1.1], [2, 5]]);
  });
});

test('a softened corner turns evenly and never leaves the outline', () => {
  const line = softenLine([[0, 0], [1, 0], [1, 1]], 0.2, 4);
  expect(line).toHaveLength(7);
  for (const { normal: [x, y] } of line) expect(Math.hypot(x, y)).toBeCloseTo(1, 9);
  const [first, last] = [line[1]!, line[5]!];
  expect([...first.at, ...last.at].map((metres) => Number(metres.toFixed(6)))).toEqual([0.8, 0, 1, 0.2]);
  expect(line[3]!.at[0]).toBeCloseTo(0.8 + 0.2 * Math.SQRT1_2, 9);
});
