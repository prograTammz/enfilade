import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { bakeAndRead, type Baked } from './baked.ts';
import { copyHome } from './homes.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 128;
const SEEN_PAST_THE_TABLE = 0.66;

type Lists = { readonly items: object[]; readonly materials: object[] };

const bakeWith = (add: (lists: Lists) => void): Promise<Baked> =>
  copyHome('sunny', (home) => add(home as unknown as Lists), async (folder) => {
    await cp('homes/fixtures/plain/models', join(folder, 'models'), { recursive: true });
    return bakeAndRead(folder, RAYS);
  });

const brightnessOf = ([red, green, blue]: readonly [number, number, number]): number => red * 0.2126 + green * 0.7152 + blue * 0.0722;

test('a table shades the floor under it in bounced light', async () => {
  const [empty, furnished] = [await bakeWith(() => {}), await bakeWith(({ items }) => void items.push({ id: 'table', model: 'test-table', room: 'room', at: [3, 2.6], turn: 0 }))];
  const change = ([x, z]: readonly [number, number]): number => brightnessOf(furnished.colourAt('room/floor', [x, 0, z])) / brightnessOf(empty.colourAt('room/floor', [x, 0, z]));
  expect(Math.abs(change([3, 2.6]) - SEEN_PAST_THE_TABLE)).toBeLessThan(0.04);
  expect(change([3, 0.5])).toBeGreaterThan(0.9);
});

const COLOURS = { red: '#c01010', white: '#e0e0e0' };

test('a red cabinet tints the white wall beside it', async () => {
  const tintWith = async (colour: string): Promise<number> => {
    const { colourAt } = await bakeWith(({ items, materials }) => {
      materials.push({ id: 'paint', colour, roughness: 0.6 });
      items.push({ id: 'cabinet', make: { kind: 'basin', width: 1.6, depth: 0.7, tall: 1, material: 'paint', cabinet: 'paint', metal: 'paint' }, room: 'room', at: [3, 0.7], turn: 0, height: 0 });
    });
    const [red, green] = colourAt('room/wall-0', [3, 0.5, 0]);
    return red / green;
  };
  expect(await tintWith(COLOURS.red)).toBeGreaterThan((await tintWith(COLOURS.white)) * 1.15);
});

test('glass and sheer cloth let the light pass', async () => {
  const [empty, hung] = [
    await bakeWith(() => {}),
    await bakeWith(({ items, materials }) => {
      materials.push({ id: 'linen', colour: '#f0f0f0', roughness: 0.9 }, { id: 'steel', colour: '#808080', roughness: 0.4, metal: true });
      items.push({ id: 'curtain', make: { kind: 'curtain', width: 1.6, height: 2.5, material: 'linen', rail: 'steel' }, room: 'room', at: [0.1, 2.2], turn: -90, height: 0 });
    }),
  ];
  const place = [2, 0, 2.2] as const;
  expect(brightnessOf(hung.colourAt('room/floor', place)) / brightnessOf(empty.colourAt('room/floor', place))).toBeGreaterThan(0.93);
});
