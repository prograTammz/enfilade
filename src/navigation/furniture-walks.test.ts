import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from '../home-builder/box-shape.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems } from '../home-builder/items.ts';
import { buildItemBlocks, type Block } from '../physics/solids.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Item, Point } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { walkBetweenFurniture, walkThroughOpenings, type Gap } from './scripted-walks.ts';

const WIDTH = 0.7;
const MODELS: Readonly<Record<string, readonly Box[]>> = {
  sofa: [[-1, 1, 0, 0.42, -0.45, 0.45], [-1, 1, 0.42, 0.85, -0.45, -0.25]],
  round: Array.from({ length: 40 }, (_, slice): Box => {
    const z = -0.5 + slice * 0.025;
    const half = Math.sqrt(Math.max(0.25 - (z + 0.0125) ** 2, 0));
    return [-half, half, 0.7, 0.74, z, z + 0.025];
  }),
};
const SHAPES = new Map(Object.entries(MODELS).map(([name, boxes]) => [name, buildColumns(shapeOfBoxes(boxes))]));
const HOME: Home = checkHome(readFileSync(new URL('../../homes/fixtures/plain/home.json', import.meta.url), 'utf8')).home!;
const MIDDLE: Point = [2.5, 2];

function furnish(model: string, halfWidth: number, turn: number): readonly Block[] {
  const [x, z] = wayOf(turn);
  const items = [-1, 1].map((side): Item => {
    const away = side * (halfWidth + WIDTH / 2);
    return { id: `${model} ${side}`, model, room: 'main', at: [MIDDLE[0] + x * away, MIDDLE[1] + z * away], turn };
  });
  return placeItems(items, ({ model }) => SHAPES.get(model!) ?? null).flatMap(buildItemBlocks);
}

function gapAt(turn: number, deep: number): Gap {
  const [x, z] = wayOf(turn);
  const ends = (out: number): readonly [Point, Point] => [-1, 1].map((side): Point => [MIDDLE[0] + (x * side * WIDTH) / 2 - z * out, MIDDLE[1] + (z * side * WIDTH) / 2 + x * out]) as [Point, Point];
  return { id: 'gap', width: WIDTH, from: HOME.rooms[0]!, to: HOME.rooms[0]!, near: ends(-deep / 2), far: ends(deep / 2) };
}

describe('100 walks through a 70 cm gap give no snags', () => {
  test.each([['between two sofas', 'sofa', 1, 0.9, 0], ['between two sofas, turned', 'sofa', 1, 0.9, 27], ['between two round tables', 'round', 0.5, 0.1, 0], ['between two round tables, turned', 'round', 0.5, 0.1, 63]])('%s', async (_, model, half, deep, turn) => {
    const report = await walkBetweenFurniture(HOME, furnish(model, half, turn), gapAt(turn, deep));
    expect(report.walks).toBe(100);
    expect(report.snags).toEqual([]);
    expect(report.deepestContact).toBeLessThan(0.001);
  });

  test('a walk against furniture that closes the gap does snag', async () => {
    const closed = furnish('sofa', 1 - WIDTH / 2, 0);
    expect((await walkBetweenFurniture(HOME, closed, gapAt(0, 0.9))).snags.length).toBe(100);
  });
});

test('walks through a doorway meet the furniture that stands in the way', async () => {
  const home: Home = checkHome(readFileSync(new URL('../../homes/fixtures/door-ahead/home.json', import.meta.url), 'utf8')).home!;
  const sofaAt = (away: number): readonly Block[] =>
    placeItems([{ id: 'sofa', model: 'sofa', room: 'room', at: [1, -0.12 - away], turn: 0 }], ({ model }) => SHAPES.get(model!) ?? null).flatMap(buildItemBlocks);
  const countSnags = async (furniture: readonly Block[]): Promise<number> => (await walkThroughOpenings(home, furniture))['inner-door']!.snags.length;
  expect(await countSnags(sofaAt(3))).toBe(0);
  expect(await countSnags(sofaAt(0.7))).toBe(100);
});
