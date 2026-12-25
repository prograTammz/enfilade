import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { ItemSpot } from './in-page/light.ts';
import { copyHome, withoutTrim } from './homes.ts';
import { runInPage } from './run-in-page.ts';
import { SHELF, writeShelf } from './shelf.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 128;

const lightOf = (item: object): Promise<readonly ItemSpot[]> =>
  copyHome('sunny', withoutTrim((home) => void Object.assign(home, { items: [item] })), async (folder) => {
    await cp('homes/fixtures/plain/models', join(folder, 'models'), { recursive: true });
    await writeShelf(folder);
    return runInPage(folder, 'compareItemWithPoints', [RAYS]);
  });

const average = (spots: readonly ItemSpot[], read: 'wanted' | 'found' = 'found'): number => spots.reduce((sum, spot) => sum + spot[read], 0) / spots.length;

test('a shelf is darker at the back than at the front edge', async () => {
  const spots = await lightOf({ id: 'shelf', model: 'shelf', room: 'room', at: [2.5, 0.25], turn: 0 });
  const [height, middle] = [SHELF.boards[2]! + SHELF.board, 0.25];
  const board = spots.filter(({ place: [x, y], facing }) => facing[1] > 0.9 && Math.abs(y - height) < 0.01 && Math.abs(x - 2.5) < 0.3);
  const [front, back] = [board.filter(({ place }) => place[2] > middle + 0.1), board.filter(({ place }) => place[2] < middle - 0.1)];
  expect(average(front)).toBeGreaterThan(average(back) * 1.25);
  for (const part of [front, back]) expect(Math.abs(average(part) / average(part, 'wanted') - 1)).toBeLessThan(0.1);
});

test('light changes smoothly across a large flat top', async () => {
  const spots = await lightOf({ id: 'table', model: 'test-table', room: 'room', at: [1.2, 1.8], turn: 0 });
  const top = spots.filter(({ place, facing }) => facing[1] > 0.9 && place[1] > 0.74);
  const errors = top.map(({ wanted, found }) => Math.abs(found / wanted - 1));
  expect(errors.reduce((sum, error) => sum + error, 0) / errors.length).toBeLessThan(0.03);
  expect(Math.max(...errors)).toBeLessThan(0.1);
});

test('the many small faces of a cabinet do not take light from each other', async () => {
  const front = { doors: 1, width: 0.6 };
  const spots = await lightOf({ id: 'cabinets', room: 'room', at: [2.5, 0.205], turn: 0, height: 1, make: { kind: 'cabinets', depth: 0.35, tall: 0.9, style: 'framed', material: 'plaster', inside: 'plaster', handle: 'plaster', units: [{ ...front, hinge: 'left' }, { ...front, hinge: 'right' }] } });
  const half = average(spots, 'wanted') / 2;
  const lit = spots.filter(({ wanted, found }) => found > 0 && wanted > half);
  const dark = lit.filter(({ wanted, found }) => found < wanted * 0.8);
  expect(lit.length).toBeGreaterThan(1000);
  expect(dark.length / lit.length).toBeLessThan(0.1);
});
