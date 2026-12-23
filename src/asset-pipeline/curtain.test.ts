import { describe, expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import type { Curtain } from '../scene-contract/home.ts';
import { CURTAIN_DEPTH, makeCurtain } from './curtain.ts';
import { toShape } from './made-shape.ts';

const CURTAIN: Curtain = { kind: 'curtain', width: 0.8, height: 2.5, material: 'linen', rail: 'steel' };

describe('a curtain', () => {
  const parts = makeCurtain(CURTAIN, 'left');
  const cloth = parts.find(({ look }) => look === 'sheer')!;
  const points = Array.from({ length: cloth.positions.length / 3 }, (_, index) => cloth.positions.slice(index * 3, index * 3 + 3) as [number, number, number]);

  test('has the size that was asked for, and its brackets reach the wall', () => {
    const { outline, top } = buildColumns(toShape(parts));
    expect(top).toBeCloseTo(2.5, 5);
    expect(Math.max(...outline.map(([x]) => Math.abs(x)))).toBeCloseTo(0.4, 5);
    expect(Math.min(...outline.map(([, z]) => z))).toBeCloseTo(-CURTAIN_DEPTH / 2, 5);
    expect(Math.max(...outline.map(([, z]) => z))).toBeCloseTo(CURTAIN_DEPTH / 2, 5);
  });

  test('hangs from under its rail to just above the floor, clear of the wall', () => {
    const heights = points.map(([, y]) => y);
    expect(Math.max(...heights)).toBeLessThan(2.5);
    expect(Math.max(...heights)).toBeGreaterThan(2.47);
    expect(Math.min(...heights)).toBeGreaterThan(0.002);
    expect(Math.min(...heights)).toBeLessThan(0.012);
    expect(Math.min(...points.map(([, , z]) => z))).toBeGreaterThan(-CURTAIN_DEPTH / 2 + 0.02);
  });

  test('has folds of different widths and depths', () => {
    const lowest = points.slice(-points.length / 30);
    const turns = lowest.filter((point, index) => index > 0 && index < lowest.length - 1 && (point[2] - lowest[index - 1]![2]) * (lowest[index + 1]![2] - point[2]) < 0);
    const widths = turns.slice(1).map(([x], index) => x - turns[index]![0]);
    expect(turns.length).toBeGreaterThan(7);
    expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(1.3);
    expect(new Set(turns.map(([, , z]) => z.toFixed(4))).size).toBe(turns.length);
  });

  test('is the same every time, and different for another name', () => {
    expect(makeCurtain(CURTAIN, 'left')).toEqual(parts);
    expect(makeCurtain(CURTAIN, 'right')).not.toEqual(parts);
  });
});
