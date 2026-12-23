import { describe, expect, test } from 'vitest';
import type { Item } from '../scene-contract/home.ts';
import { shapeOfBoxes, type Box } from './box-shape.ts';
import { buildColumns } from './columns.ts';
import { placeItems, type PlacedItem } from './items.ts';
import { findBoards, type WantedBoards } from './shelf.ts';

const SIDES: readonly Box[] = [[-0.5, -0.48, 0, 1.4, -0.15, 0.15], [0.48, 0.5, 0, 1.4, -0.15, 0.15]];
const BOARDS: readonly Box[] = [0.08, 0.5, 0.9, 1.38].map((low): Box => [-0.48, 0.48, low, low + 0.02, -0.15, 0.15]);
const VASE: Box = [0.1, 0.2, 0.92, 1.1, -0.05, 0.1];
const build = (boxes: readonly Box[], more: Partial<Item> = {}): PlacedItem => {
  const item: Item = { id: 'shelf', model: 'shelf', room: 'room', at: [2, 3], turn: 0, ...more };
  return placeItems([item], () => buildColumns(shapeOfBoxes(boxes)))[0]!;
};
const isJustInside = (found: number, edge: number): boolean => edge - found > -1e-6 && edge - found < 0.0101;
const WANTED: WantedBoards = { at: [2, 3], turn: 0, width: 2, depth: 0.2, height: undefined };

describe('finding the free boards of a shelf', () => {
  test('finds every covered board, between the sides and at the front', () => {
    const boards = findBoards(build([...SIDES, ...BOARDS]), WANTED);
    expect(boards.map(({ height }) => Number(height.toFixed(3)))).toEqual([0.1, 0.52, 0.92]);
    expect(boards.map(({ clear }) => Number(clear.toFixed(3)))).toEqual([0.4, 0.38, 0.46]);
    for (const { from, to, front, deep } of boards) {
      expect([isJustInside(-from, 0.48), isJustInside(to, 0.48), isJustInside(front, 0.15)]).toEqual([true, true, true]);
      expect(deep).toBeCloseTo(0.2, 5);
    }
  });

  test('keeps to the width that was asked for, around the place that was asked for', () => {
    const [first] = findBoards(build([...SIDES, ...BOARDS]), { ...WANTED, at: [2.2, 3], width: 0.4 });
    expect([isJustInside(-first!.from, 0.2), isJustInside(first!.to, 0.2)]).toEqual([true, true]);
  });

  test('stays beside what already stands on a board', () => {
    const boards = findBoards(build([...SIDES, ...BOARDS, VASE]), WANTED);
    expect(boards.map(({ height }) => Number(height.toFixed(2)))).toEqual([0.1, 0.52, 0.92]);
    expect([isJustInside(boards[0]!.to, 0.48), isJustInside(boards[2]!.to, 0.1)]).toEqual([true, true]);
  });

  test('a height means one board, also the open one on top', () => {
    const shelf = build([...SIDES, ...BOARDS]);
    expect(findBoards(shelf, { ...WANTED, height: 0.6 }).map(({ height }) => Number(height.toFixed(2)))).toEqual([0.52]);
    expect(findBoards(shelf, { ...WANTED, height: 1.4 }).map(({ clear }) => clear)).toEqual([Infinity]);
    expect(findBoards(shelf, { ...WANTED, height: 0.03 })).toEqual([]);
  });

  test('works for a turned shelf, a shallow one and a single board', () => {
    const turned = findBoards(build([...SIDES, ...BOARDS], { turn: 90 }), { ...WANTED, turn: 90 });
    expect(turned).toHaveLength(3);
    expect(turned[0]!.to - turned[0]!.from).toBeCloseTo(0.96, 1);
    expect(isJustInside(findBoards(build([[-0.4, 0.4, 0, 0.03, -0.07, 0.07]]), WANTED)[0]!.deep, 0.14)).toBe(true);
  });

  test('finds nothing where boards are too close together, or away from the shelf', () => {
    expect(findBoards(build([[-0.5, 0.5, 0, 0.02, -0.15, 0.15], [-0.5, 0.5, 0.18, 0.2, -0.05, 0.05]]), { ...WANTED, height: 0.05 })).toEqual([]);
    expect(findBoards(build([...SIDES, ...BOARDS]), { ...WANTED, at: [5, 3], width: 1 })).toEqual([]);
  });
});
