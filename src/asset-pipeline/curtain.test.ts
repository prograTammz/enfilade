import { describe, expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import { moveJoint } from '../home-builder/joints.ts';
import type { Vec3 } from '../home-builder/surface.ts';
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

describe('a curtain that closes', () => {
  const parts = makeCurtain({ ...CURTAIN, width: 0.5, closes: { to: 1.1, stays: 'left', lets: 0.25 } }, 'pair-left');
  const cloth = parts.find(({ look }) => look === 'sheer')!;
  const joint = cloth.joint!;
  const pointsAt = (share: number): readonly Vec3[] => {
    const { rows, shift } = moveJoint(joint, share);
    return Array.from({ length: cloth.positions.length / 3 }, (_, index) => rows.map((row, axis) => row.reduce((sum, part, from) => sum + part * cloth.positions[index * 3 + from]!, shift[axis]!)) as unknown as Vec3);
  };
  const spreadOf = (points: readonly Vec3[], axis: number): readonly [number, number] => [Math.min(...points.map((point) => point[axis]!)), Math.max(...points.map((point) => point[axis]!))];

  test('stays where it is gathered and reaches as far as it was asked to', () => {
    expect(spreadOf(pointsAt(0), 0)[0]).toBeCloseTo(-0.25, 2);
    expect(spreadOf(pointsAt(0), 0)[1]).toBeCloseTo(0.25, 2);
    expect(spreadOf(pointsAt(1), 0)[0]).toBeCloseTo(-0.25, 2);
    expect(spreadOf(pointsAt(1), 0)[1]).toBeCloseTo(0.85, 2);
  });

  test('keeps its cloth: folds get flatter as it closes, and never vanish', () => {
    const row = (points: readonly Vec3[]): readonly Vec3[] => points.slice(-points.length / 30);
    const lengthAt = (share: number): number => row(pointsAt(share)).slice(1).reduce((sum, [x, , z], index, all) => sum + (index === 0 ? 0 : Math.hypot(x - all[index - 1]![0], z - all[index - 1]![2])), 0);
    const deepAt = (share: number): number => spreadOf(row(pointsAt(share)), 2).reduce((low, high) => high - low);
    expect(lengthAt(1) / lengthAt(0)).toBeGreaterThan(0.95);
    expect(lengthAt(1) / lengthAt(0)).toBeLessThan(1.05);
    expect(deepAt(1)).toBeLessThan(deepAt(0));
    expect(deepAt(1)).toBeGreaterThan(0.02);
  });

  test('has a rail as long as the shut curtain', () => {
    const [low, high] = spreadOf(Array.from({ length: parts[1]!.positions.length / 3 }, (_, index) => parts[1]!.positions.slice(index * 3, index * 3 + 3) as unknown as Vec3), 0);
    expect([low, high]).toEqual([-0.25, expect.closeTo(0.85, 5)]);
  });
});
