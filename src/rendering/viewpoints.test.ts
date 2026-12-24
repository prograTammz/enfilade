import { expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from '../home-builder/box-shape.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems } from '../home-builder/items.ts';
import type { Point, Room } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import { chooseViewpoint } from './viewpoints.ts';

const room = (...outline: readonly Point[]): Room => ({ id: 'room', outline, height: 2.7, floor: 'oak' });
const SQUARE = room([0, 0], [4, 0], [4, 4], [0, 4]);
const place = (box: Box, at: Point) => placeItems([{ id: 'thing', room: 'room', at, turn: 0 }], () => buildColumns(shapeOfBoxes([box])));

test('an empty room is seen from its middle', () => {
  const [x, y, z] = chooseViewpoint(SQUARE, []);
  expect([x, y, z]).toEqual([expect.closeTo(2, 0), expect.closeTo(1.35, 5), expect.closeTo(2, 0)]);
});

test('the viewpoint keeps clear of a tall cupboard in the middle', () => {
  const [x, , z] = chooseViewpoint(SQUARE, place([-0.5, 0.5, 0, 2.2, -0.5, 0.5], [2, 2]));
  expect(Math.hypot(Math.max(Math.abs(x - 2) - 0.5, 0), Math.max(Math.abs(z - 2) - 0.5, 0))).toBeGreaterThan(0.4);
});

test('a low table does not move the viewpoint', () => {
  expect(chooseViewpoint(SQUARE, place([-0.5, 0.5, 0, 0.5, -0.5, 0.5], [2, 2]))).toEqual(chooseViewpoint(SQUARE, []));
});

test.each<[string, Room]>([
  ['an L', room([0, 0], [6, 0], [6, 1.4], [1.4, 1.4], [1.4, 6], [0, 6])],
  ['a slanted wall', room([0, 0], [5, 0], [3, 4], [0, 4])],
  ['a narrow cupboard', room([0, 0], [0.5, 0], [0.5, 0.6], [0, 0.6])],
])('a room shaped as %s is seen from inside it', (_name, shaped) => {
  const [x, , z] = chooseViewpoint(shaped, []);
  expect(isInside([x, z], shaped.outline)).toBe(true);
});
