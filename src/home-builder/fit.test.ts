import { describe, expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Item, Point, Problem } from '../scene-contract/home.ts';
import { shapeOfBoxes, type Box } from './box-shape.ts';
import { buildColumns } from './columns.ts';
import { findFitProblems, FINE_CELL } from './fit.ts';
import { placeItems } from './items.ts';

const legs = (x: number, z: number, thick: number, high: number): readonly Box[] =>
  [-x, x - thick].flatMap((left) => [-z, z - thick].map((back): Box => [left, left + thick, 0, high, back, back + thick]));

const MODELS: Readonly<Record<string, readonly Box[]>> = {
  table: [[-0.9, 0.9, 0.7, 0.74, -0.45, 0.45], ...legs(0.9, 0.45, 0.06, 0.7)],
  chair: [[-0.22, 0.22, 0.42, 0.45, -0.22, 0.22], [-0.22, 0.22, 0.45, 0.9, -0.22, -0.18], ...legs(0.22, 0.22, 0.04, 0.42)],
  sofa: [[-1, 1, 0, 0.42, -0.45, 0.45], [-1, 1, 0.42, 0.85, -0.45, -0.25]],
  shelf: [[-0.5, -0.48, 0, 2, -0.15, 0.15], [0.48, 0.5, 0, 2, -0.15, 0.15], ...[0.1, 0.6, 1.1, 1.6, 1.98].map((height): Box => [-0.48, 0.48, height, height + 0.02, -0.15, 0.15])],
  cup: [[-0.04, 0.04, 0, 0.09, -0.04, 0.04]],
  rug: [[-1.2, 1.2, 0, 0.012, -0.8, 0.8]],
  mirror: [[-0.3, 0.3, 0, 0.8, -0.01, 0.01]],
  wardrobe: [[-0.6, 0.6, 0, 2.4, -0.3, 0.3]],
};
const shapesOf = (cell?: number) => new Map(Object.entries(MODELS).map(([name, boxes]) => [name, buildColumns(shapeOfBoxes(boxes), cell)]));
const [COARSE, FINE] = [shapesOf(), shapesOf(FINE_CELL)];

const item = (id: string, model: string, at: Point, more: Partial<Item> = {}): Item => ({ id, model, room: 'main', at, turn: 0, ...more });

function furnish(items: readonly Item[]): Home {
  const { home, problems } = checkHome(
    JSON.stringify({
      format: 1,
      rooms: [
        { id: 'main', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.3, floor: 'oak' },
        { id: 'side', outline: [[5.12, 0], [8.12, 0], [8.12, 4], [5.12, 4]], height: 2.7, floor: 'oak' },
      ],
      openings: [{ id: 'between', kind: 'door', wall: ['main', 1], at: 2.8, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' }],
      items,
      materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }],
    }),
  );
  expect(problems).toEqual([]);
  return home!;
}

const check = (...items: readonly Item[]): readonly Problem[] => findFitProblems(furnish(items), placeItems(items, ({ model }) => COARSE.get(model!)!), ({ item: { model } }) => FINE.get(model!)!);

const TABLE = item('table', 'table', [2, 2]);
const AROUND = [item('north', 'chair', [2, 1.5]), item('south', 'chair', [2, 2.5], { turn: 180 }), item('west', 'chair', [1.15, 2], { turn: -90 })];

test('says when a shelf has no free board for books', () => {
  const books: Item = { id: 'novels', make: { kind: 'books', width: 1, depth: 0.2, material: 'oak', paper: 'oak' }, room: 'main', at: [2, 2], turn: 0, on: 'wardrobe' };
  const nothing = buildColumns({ positions: new Float32Array(), indices: new Uint32Array() });
  const items = [item('wardrobe', 'chair', [2, 2], { turn: 90 }), books];
  const problems = findFitProblems(furnish(items), placeItems(items, ({ model }) => (model ? COARSE.get(model)! : nothing)), ({ item: { model } }) => (model ? FINE.get(model)! : nothing));
  expect(problems.map(({ item: id }) => id)).toEqual(['novels']);
  expect(problems[0]!.problem).toBe('"wardrobe" has no free board for books there.');
  expect(problems[0]!.fix).toMatch(/19 cm of height and 11 cm of depth.*\[2, 2\] and 90/);
});

describe('five correct rooms have no problems', () => {
  test('chairs pushed under a table', () => expect(check(TABLE, ...AROUND)).toEqual([]));
  test('cups on a table and on every board of a shelf', () =>
    expect(check(TABLE, item('cup', 'cup', [2.3, 2.1], { on: 'table' }), item('shelf', 'shelf', [0.15, 1], { turn: -90 }), ...[0.12, 0.62, 1.12, 1.62].map((height, index) => item(`cup-${index}`, 'cup', [0.15, 0.8 + index * 0.1], { on: 'shelf', height })))).toEqual([]));
  test('a sofa and a table standing on a rug that reaches under both', () =>
    expect(check(item('rug', 'rug', [1.5, 1.5]), item('sofa', 'sofa', [1.5, 0.46]), item('table', 'table', [1.5, 2]))).toEqual([]));
  test('a mirror on the wall above a sofa that touches the wall', () => expect(check(item('sofa', 'sofa', [2, 0.45]), item('mirror', 'mirror', [2, 0.01], { height: 1.2 }))).toEqual([]));
  test('turned furniture side by side, clear of the door', () => expect(check(item('sofa', 'sofa', [1.3, 1.3], { turn: 45 }), item('chair', 'chair', [3.4, 0.6], { turn: 30 }), item('other', 'chair', [3.9, 0.6], { turn: 10 }))).toEqual([]));
});

describe('ten mistakes are found, named and given a fix', () => {
  test.each<readonly [string, readonly Item[], string, RegExp, RegExp]>([
    ['two chairs in the same place', [item('one', 'chair', [1, 1]), item('two', 'chair', [1.3, 1.1])], 'two', /overlaps "one"/, /Set "at" to \[/],
    ['a chair pushed through the table leg', [TABLE, item('chair', 'chair', [1.1, 1.6])], 'chair', /overlaps "table"/, /Set "at" to \[/],
    ['a sofa in the wall', [item('sofa', 'sofa', [2, 0.4])], 'sofa', /goes 5 cm into side 0 of "main"/, /Set "at" to \[2, 0\.45\]/],
    ['a corner turned into the wall', [item('sofa', 'sofa', [1, 2], { turn: 45 })], 'sofa', /goes 3 cm into side 3 of "main"/, /Set "at" to \[1\.03, 2\]/],
    ['a wardrobe higher than the room', [item('wardrobe', 'wardrobe', [2, 0.3])], 'wardrobe', /top is at 2\.40 m, but "main" is 2\.3 m high/, /lower model/],
    ['a mirror in the air', [item('mirror', 'mirror', [2, 0.03], { height: 1.2 })], 'mirror', /hangs in the air, 2 cm from the nearest wall/, /Set "at" to \[2, 0\.01\]/],
    ['a cup half off the table', [TABLE, item('cup', 'cup', [2.92, 2], { on: 'table' })], 'cup', /of its base hangs over the edge of "table"/, /\[2, 2\]/],
    ['a cup beside the table it stands on', [TABLE, item('cup', 'cup', [3.4, 2], { on: 'table' })], 'cup', /not above "table"/, /\[2, 2\]/],
    ['a cup on something that is not there', [TABLE, item('cup', 'cup', [2, 2], { on: 'tabl' })], 'cup', /no such item/, /Did you mean "table"/],
    ['a chair in the path of the door', [item('chair', 'chair', [4.5, 3.2])], 'chair', /in the path of the door "between"/, /let the door swing the other way/],
  ])('%s', (_, items, id, problem, fix) => {
    const found = check(...items);
    expect(found.map((one) => one.item)).toEqual([id]);
    expect(found[0]!.problem).toMatch(problem);
    expect(found[0]!.fix).toMatch(fix);
  });

  test('two things that stand on each other', () => {
    expect(check(item('a', 'cup', [1, 1], { on: 'b' }), item('b', 'cup', [1, 1], { on: 'a' })).map(({ problem }) => problem)).toEqual([expect.stringContaining('does not stand on anything itself'), expect.stringContaining('does not stand on anything itself')]);
  });

  test('a cup below every board of a shelf', () => {
    const [found] = check(item('shelf', 'shelf', [2, 0.15]), item('cup', 'cup', [2, 0.15], { on: 'shelf', height: 0.05 }));
    expect(found).toMatchObject({ item: 'cup', problem: expect.stringContaining('nothing to stand on at or below 0.05 m'), fix: expect.stringContaining('0.12, 0.62, 1.12, 1.62, 2') });
  });
});

describe('the marks', () => {
  const chairsApart = (gap: number): readonly Problem[] => check(item('one', 'sofa', [1.5, 1]), item('two', 'sofa', [1.5, 1.9 + gap]));

  test('an overlap over 1 cm is reported, and touching or less is not', () => {
    expect(chairsApart(0)).toEqual([]);
    expect(chairsApart(-0.005)).toEqual([]);
    expect(chairsApart(-0.02)).toHaveLength(1);
  });

  test('a gap over 5 mm to the wall is floating, and less is not', () => {
    const hang = (gap: number): readonly Problem[] => check(item('mirror', 'mirror', [2, 0.01 + gap], { height: 1.2 }));
    expect(hang(0)).toEqual([]);
    expect(hang(0.004)).toEqual([]);
    expect(hang(0.006)).toHaveLength(1);
  });

  test('the suggested place really is free', () => {
    const [found] = check(item('one', 'chair', [1, 1]), item('two', 'chair', [1.3, 1.1]));
    const at = JSON.parse(/\[[^\]]+\]/.exec(found!.fix)![0]) as Point;
    expect(check(item('one', 'chair', [1, 1]), item('two', 'chair', at))).toEqual([]);
  });
});

describe('a room with a corner cut out of it', () => {
  const boxes: Readonly<Record<string, readonly Box[]>> = {
    cupboard: [[-0.5, 0.5, 0, 2, -0.3, 0.3]],
    high: [[-0.4, 0.4, 0, 0.6, -0.15, 0.15]],
    hood: [[-0.3, 0.3, 0, 0.1, -0.1, 0.1]],
    bowl: [[-0.2, 0.2, 0, 0.2, -0.15, 0.15]],
    top: [[-1, 1, 0, 0.03, 0.2, 0.3], [-1, 1, 0, 0.03, -0.3, -0.2], [-1, -0.25, 0, 0.03, -0.2, 0.2], [0.25, 1, 0, 0.03, -0.2, 0.2]],
  };
  const columns = new Map(Object.entries(boxes).map(([name, shape]) => [name, buildColumns(shapeOfBoxes(shape), FINE_CELL)]));
  const top: Item = { id: 'top', room: 'main', at: [1, 0.3], turn: 0, height: 0.87, make: { kind: 'board', width: 2, depth: 0.6, tall: 0.03, material: 'oak', holes: [{ at: [0, 0], width: 0.5, depth: 0.4 }] } };
  const look = (...items: readonly Item[]): readonly string[] => {
    const { home, problems } = checkHome(JSON.stringify({ format: 1, rooms: [{ id: 'main', outline: [[0, 0], [3, 0], [3, 1], [5, 1], [5, 4], [0, 4]], height: 2.6, floor: 'oak' }], openings: [], items, materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }] }));
    expect(problems).toEqual([]);
    return findFitProblems(home!, placeItems(items, ({ model }) => columns.get(model ?? 'top')!), ({ item: { model } }) => columns.get(model ?? 'top')!).map(({ item: id, problem }) => `${id}: ${problem}`);
  };

  test('furniture may stand against both walls of the corner', () => {
    expect(look(item('a', 'cupboard', [2.5, 0.3]), item('b', 'cupboard', [3.5, 1.3]), item('c', 'cupboard', [4.7, 1.5], { turn: 90 }))).toEqual([]);
  });
  test('furniture pushed into the cut-out part is still found', () => {
    expect(look(item('a', 'cupboard', [2.8, 0.3]))).toEqual([expect.stringContaining('a: It goes 30 cm into side 1')]);
    expect(look(item('b', 'cupboard', [4, 1.2]))).toEqual([expect.stringContaining('b: It goes 10 cm into side 2')]);
  });
  test('something may hang under a cupboard or sit in the hole of a board, but not next to them', () => {
    const high = item('high', 'high', [1, 0.15], { height: 1.7 });
    expect(look(top, high, item('hood', 'hood', [1, 0.2], { height: 1.6 }), item('bowl', 'bowl', [1, 0.3], { height: 0.75 }))).toEqual([]);
    expect(look(top, high, item('hood', 'hood', [1, 0.2], { height: 1.5 }), item('bowl', 'bowl', [1, 0.3], { height: 0.6 }))).toEqual([expect.stringContaining('hood: It hangs in the air'), expect.stringContaining('bowl: It hangs in the air')]);
  });
});
