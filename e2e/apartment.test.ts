import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { check } from '../src/agent-tools/check.ts';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { STILL } from '../src/controls/intent.ts';
import { buildHome } from '../src/home-builder/build-home.ts';
import { findDoorAhead } from '../src/navigation/door-ahead.ts';
import { walkBetweenFurniture, walkThroughOpenings } from '../src/navigation/scripted-walks.ts';
import { chooseStart, createWalker } from '../src/navigation/walker.ts';
import { buildItemBlocks, buildSolids, distanceToSolid, type Block } from '../src/physics/solids.ts';
import { createWorld, STEP_SECONDS } from '../src/physics/world.ts';
import { loadFurniture } from '../src/runtime/load-furniture.ts';
import type { Home, Item, Point } from '../src/scene-contract/home.ts';
import { isInside } from '../src/scene-contract/plan.ts';
import { lookAt } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, SIZE, spread, type Place } from './places.ts';

const FOLDER = 'homes/apartment';
const WANTED: Readonly<Record<string, readonly string[]>> = {
  living: ['curtain', 'sofa', 'throw', 'rug', 'glass-table', 'lounge-chair', 'floor-lamp', 'bookshelf', 'books', 'dining-table', 'dining-chair', 'tall-plant', 'broad-plant', 'tea-set', 'book-pile'],
  hallway: ['mirror', 'console-table'],
  bathroom: ['basin', 'toilet', 'shower-screen', 'small-mirror'],
};
const TOUR: readonly Point[] = [[7.8, 1.94], [6.6, 1.94], [3.6, 2.4], [2.1, 2.35], [1.45, 1.7], [2.1, 2.35], [3, 2.6], [3, 5.1], [6.9, 5.1], [6.9, 2.6], [6.6, 1.94], [7.8, 1.94], [7.9, 1.2], [9.3, 1.2], [10.7, 1.4], [10.7, 0.8]];
const VIEWS: Readonly<Record<string, readonly [Place, Place]>> = {
  living: [[6.6, 1.6, 2.2], [1.2, 0.8, 2.4]],
  hallway: [[7.75, 1.6, 3.9], [8.3, 0.9, 1.2]],
  bathroom: [[9, 1.6, 1.8], [10, 0.8, 0]],
};

const between = (a: Point, b: Point, share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
const kindOf = ({ model, make }: Item): string => model ?? make!.kind;

async function openHome(): Promise<{ readonly home: Home; readonly blocksOf: (...ids: readonly string[]) => readonly Block[] }> {
  const { home } = await check(FOLDER);
  const { placed } = await loadFurniture(home!, async (path) => new Blob([await readFile(join(FOLDER, path))]), () => {});
  const blocks = placed.flatMap(buildItemBlocks);
  return { home: home!, blocksOf: (...ids) => (ids.length === 0 ? blocks : blocks.filter(({ id }) => ids.includes(id))) };
}

function findNearest(blocks: readonly Block[], others: readonly Block[]): Point {
  const edges = blocks.flatMap(({ outline }) => outline.flatMap((corner, index) => spread(0, 1, 101).map((share) => between(corner, outline[(index + 1) % outline.length]!, share))));
  const away = (point: Point): number => Math.min(...others.map((other) => distanceToSolid(point, other)));
  return edges.reduce((best, point) => (away(point) < away(best) ? point : best));
}

test('the apartment has everything on its list, and nothing overlaps, floats or blocks the way', async () => {
  const { problems, light, home } = await check(FOLDER);
  expect(problems).toEqual([]);
  expect(light).toBe('ready');
  for (const [room, wanted] of Object.entries(WANTED)) expect(home!.items.filter((item) => item.room === room).map(kindOf), room).toEqual(expect.arrayContaining([...wanted]));
  const count = (kind: string): number => home!.items.filter((item) => kindOf(item) === kind).length;
  expect([count('dining-chair'), count('curtain')]).toEqual([6, 4]);
});

test('100 walks through each door and through the 70 cm gap give no snags', async () => {
  const { home, blocksOf } = await openHome();
  const doors = await walkThroughOpenings(home, blocksOf());
  expect(Object.keys(doors)).toEqual(['living-door', 'bathroom-door']);
  const [table, chair] = [blocksOf('glass-table'), blocksOf('lounge-chair')];
  const ends: readonly [Point, Point] = [findNearest(table, chair), findNearest(chair, table)];
  const across: Point = [ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]];
  const width = Math.hypot(...across);
  expect(width).toBeGreaterThan(0.69);
  expect(width).toBeLessThan(0.71);
  const room = home.rooms.find(({ id }) => id === 'living')!;
  const beside = (deep: number): readonly [Point, Point] => ends.map(([x, z]): Point => [x - (across[1] / width) * deep, z + (across[0] / width) * deep]) as [Point, Point];
  const gap = await walkBetweenFurniture(home, blocksOf(), { id: 'gap', width, from: room, to: room, near: beside(-0.05), far: beside(0.05) });
  for (const report of [...Object.values(doors), gap]) {
    expect(report).toMatchObject({ walks: 100, snags: [] });
    expect(report.deepestContact).toBeLessThan(0.001);
  }
});

test('a visitor walks from the front door through every room, opening the doors on the way', async () => {
  const { home, blocksOf } = await openHome();
  const building = buildHome(home);
  const world = await createWorld([...buildSolids(home, building.holes), ...blocksOf()], building.swings);
  const walker = createWalker(world, chooseStart(home, building.holes));
  const visited = new Set<string>();
  for (const [x, z] of TOUR) {
    const distance = (): number => Math.hypot(x - walker.view.position[0], z - walker.view.position[2]);
    for (let step = 0; step < 15 / STEP_SECONDS && distance() > 0.12; step += 1) {
      const { position, yaw } = walker.view;
      const door = findDoorAhead(world, walker.view);
      if (door && !door.isOpening) door.use();
      const turn = Math.atan2(position[0] - x, position[2] - z) - yaw;
      walker.update({ ...STILL, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), forward: door?.isMoving ? 0 : 1 }, STEP_SECONDS);
      for (const { id, outline } of home.rooms) if (isInside([position[0], position[2]], outline)) visited.add(id);
    }
    expect(distance(), `on the way to ${x}, ${z} the visitor got stuck at ${walker.view.position}`).toBeLessThan(0.12);
  }
  expect([...visited].toSorted()).toEqual(home.rooms.map(({ id }) => id).toSorted());
});

test('every room can be seen, and none is black or washed out', async () => {
  const [served, browser] = await Promise.all([serveHome(FOLDER), openHidden()]);
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const errors: string[] = [];
    page.on('pageerror', ({ message }) => errors.push(message));
    for (const [room, [from, at]] of Object.entries(VIEWS)) {
      const picture = await lookAt(page, served.address, from, at);
      const pixels = spread(20, SIZE.width - 20, 40).flatMap((x) => spread(20, SIZE.height - 20, 24).map((y) => [Math.round(x), Math.round(y)] as const));
      const lights = (await readPixels(page, picture, pixels)).map(brightness).toSorted((a, b) => a - b);
      expect(lights[Math.floor(lights.length / 2)]!, room).toBeGreaterThan(150);
      expect(lights[Math.floor(lights.length / 2)]!, room).toBeLessThan(690);
    }
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
});
