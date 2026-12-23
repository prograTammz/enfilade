import { describe, expect, test } from 'vitest';
import type { Point } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import { shapeOfBoxes, type Box } from './box-shape.ts';
import { buildColumns } from './columns.ts';
import { findWalkPieces } from './walk-shape.ts';

const piecesOf = (boxes: readonly Box[], floor = 0) => findWalkPieces(buildColumns(shapeOfBoxes(boxes)), floor);
const LEGS = [-0.6, 0.55].flatMap((x) => [-0.4, 0.35].map((z): Box => [x, x + 0.05, 0, 0.7, z, z + 0.05]));

describe('what a visitor walks into', () => {
  test('a table is one block, also between its legs', () => {
    const pieces = piecesOf([...LEGS, [-0.6, 0.6, 0.7, 0.74, -0.4, 0.4]]);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]!.outline).toHaveLength(4);
    expect(isInside([0, 0], pieces[0]!.outline)).toBe(true);
    expect(pieces[0]!.high).toBeCloseTo(0.74, 5);
  });

  test('a rug can be stepped on, and a lamp above head height walked under', () => {
    expect(piecesOf([[-1, 1, 0, 0.03, -1, 1]])).toEqual([]);
    expect(piecesOf([[-0.2, 0.2, 0, 0.3, -0.2, 0.2]], 1.9)).toEqual([]);
    expect(piecesOf([[-0.2, 0.2, 0, 0.3, -0.2, 0.2]], 1.6)).toHaveLength(1);
  });

  test('the free corner of an L-shaped sofa stays free', () => {
    const pieces = piecesOf([[-1.2, 1.2, 0, 0.8, -0.8, 0.1], [-1.2, -0.3, 0, 0.8, 0.1, 0.8]]);
    const covers = (point: Point): boolean => pieces.some(({ outline }) => isInside(point, outline));
    expect(pieces.length).toBeLessThanOrEqual(3);
    expect([[1, -0.5], [-1, 0.7], [-1, -0.7]].map((point) => covers(point as unknown as Point))).toEqual([true, true, true]);
    expect([[0.6, 0.5], [1.1, 0.7], [0, 0.4]].map((point) => covers(point as unknown as Point))).toEqual([false, false, false]);
  });
});
