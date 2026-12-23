import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from '../home-builder/box-shape.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems } from '../home-builder/items.ts';
import { findHoles } from '../home-builder/openings.ts';
import { buildItemBlocks, buildSolids } from '../physics/solids.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Item, Point, Problem } from '../scene-contract/home.ts';
import { findBlockedRooms } from './reach.ts';
import { chooseStart } from './walker.ts';

const MODELS: Readonly<Record<string, readonly Box[]>> = {
  sofa: [[-1, 1, 0, 0.8, -0.45, 0.45]],
  screen: [[-1.25, 1.25, 0, 1.8, -0.05, 0.05]],
  rug: [[-1.4, 1.4, 0, 0.02, -1.4, 1.4]],
};
const SHAPES = new Map(Object.entries(MODELS).map(([name, boxes]) => [name, buildColumns(shapeOfBoxes(boxes))]));
const HOME: Home = checkHome(readFileSync(new URL('../../homes/fixtures/plain/home.json', import.meta.url), 'utf8')).home!;
const item = (id: string, model: string, at: Point, turn = 0): Item => ({ id, model, room: 'main', at, turn });

function check(...items: readonly Item[]): readonly Problem[] {
  const holes = findHoles(HOME);
  return findBlockedRooms(HOME, buildSolids(HOME, holes), placeItems(items, ({ model }) => SHAPES.get(model!) ?? null).flatMap(buildItemBlocks), chooseStart(HOME, holes).place);
}

describe('rooms nobody can reach', () => {
  test('furniture beside the way is fine', () => expect(check(item('sofa', 'sofa', [2.5, 0.45]), item('rug', 'rug', [3.5, 2]))).toEqual([]));

  test('a small corner behind a sofa is fine', () => expect(check(item('sofa', 'sofa', [1.05, 1.05], -45))).toEqual([]));

  test('a sofa in front of the passage is named', () => {
    const found = check(item('chair-side', 'sofa', [2.5, 0.45]), item('sofa', 'sofa', [4.5, 2], 90));
    expect(found).toEqual([{ item: 'sofa', problem: expect.stringMatching(/^It blocks the way\. Only 0% of the free floor of "side"/), fix: expect.stringContaining('at least 0.6 m') }]);
  });

  test('of two overlapping screens, one is named, and two rows of them are blamed on the room', () => {
    const row = (x: number): readonly Item[] => [item(`near ${x}`, 'screen', [x, 1.2], 90), item(`far ${x}`, 'screen', [x, 2.9], 90)];
    expect(check(...row(4.1)).map(({ item: id }) => id)).toEqual(['near 4.1']);
    expect(check(...row(4.3), ...row(3.6))).toEqual([{ item: 'side', problem: expect.stringContaining('Only 0%'), fix: expect.stringContaining('Several items block the way') }]);
    expect(check(item('near', 'screen', [4.1, 1.2], 90))).toEqual([]);
  });

  test('a gap of 60 cm is enough, and 45 cm is not', () => {
    const leave = (gap: number): readonly Problem[] => check(item('one', 'screen', [4, 1.25], 90), item('two', 'screen', [4, 2.5 + gap + 1.25], 90));
    expect(leave(0.6)).toEqual([]);
    expect(leave(0.45)).toHaveLength(1);
  });
});
