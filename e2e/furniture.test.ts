import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { changeMaterials, copyHome, lookAt, withHome } from './homes.ts';
import { countDifferentPixels, photographStill, readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

const table = (at: readonly [number, number], turn = 0): object => ({ id: 'table', model: 'test-table', room: 'main', at, turn });

test('a table is drawn at its place and turn, and shades the floor from the sun', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 2.5, 3.9], [2.5, 0.2, 2.2]];
    const places = { middle: [2.5, 0.75, 1.9], longEnd: [2, 0.75, 1.9], turnedEnd: [2.5, 0.75, 2.4], shade: [2.5, 0, 2.9], besideShade: [3.3, 0, 2.9] } as const;
    const look = async (items: readonly object[]): Promise<Readonly<Record<keyof typeof places, number>>> => {
      let colours: readonly (readonly [number, number, number])[] = [];
      await withHome('plain', (home) => Object.assign(home, { items, sun: { compass: 0, height: 34 } }), async (address) => {
        const picture = await lookAt(page, address, from!, at!);
        colours = await readPixels(page, picture, Object.values(places).map((place) => findPixel(place, from!, at!)!));
      });
      return Object.fromEntries(Object.keys(places).map((name, index) => [name, brightness(colours[index]!)])) as Record<keyof typeof places, number>;
    };
    const [empty, straight, turned] = [await look([]), await look([table([2.5, 1.9])]), await look([table([2.5, 1.9], 90)])];
    const hasChanged = (seen: typeof empty, name: keyof typeof places): boolean => Math.abs(seen[name] - empty[name]) > 12;
    expect([hasChanged(straight, 'middle'), hasChanged(straight, 'longEnd'), hasChanged(straight, 'turnedEnd')]).toEqual([true, true, false]);
    expect([hasChanged(turned, 'middle'), hasChanged(turned, 'longEnd'), hasChanged(turned, 'turnedEnd')]).toEqual([true, false, true]);
    expect(straight.shade).toBeLessThan(empty.shade * 0.75);
    expect(Math.abs(straight.besideShade - empty.besideShade)).toBeLessThan(3);
  } finally {
    await browser.close();
  }
});

test('a curtain is seen by its folds, and the sun shines through it as if it were not there', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 1.7, 3.6], [2.5, 0.8, 0]];
    const curtain = { id: 'curtain', make: { kind: 'curtain', width: 2, height: 2.5, material: 'tiles', rail: 'tiles' }, room: 'main', at: [2.5, 0.06], turn: 0, height: 0 };
    const floor: readonly Place[] = [[2.2, 0, 1.5], [2.5, 0, 1.5], [2.8, 0, 1.6]];
    const acrossWindow = [1.8, 2, 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.8, 2.9, 3, 3.2].map((x): Place => [x, 1.6, 0.06]);
    const look = async (items: readonly object[]): Promise<readonly number[]> => {
      let seen: readonly number[] = [];
      await withHome('plain', (home) => Object.assign(home, { items, sun: { compass: 0, height: 34 } }), async (address) => {
        const picture = await lookAt(page, address, from!, at!);
        seen = (await readPixels(page, picture, [...floor, ...acrossWindow].map((place) => findPixel(place, from!, at!)!))).map(brightness);
      });
      return seen;
    };
    const unevenness = (seen: readonly number[]): number => Math.max(...seen.slice(floor.length)) - Math.min(...seen.slice(floor.length));
    const [without, hung] = [await look([]), await look([curtain])];
    expect(Math.max(...floor.map((_, index) => Math.abs(without[index]! - hung[index]!)))).toBeLessThan(3);
    expect(unevenness(without)).toBeLessThan(3);
    expect(unevenness(hung)).toBeGreaterThan(40);
  } finally {
    await browser.close();
  }
});

test('a thin board that faces the sun is as bright as a thick one', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 1.4, 1.6], [2.5, 0.6, 3.6]];
    const basin = { id: 'basin', make: { kind: 'basin', width: 0.8, depth: 0.46, tall: 0.55, material: 'plaster', cabinet: 'plaster', metal: 'plaster' }, room: 'main', at: [2.5, 3.77], turn: 180, height: 0.3 };
    const [thick, thin]: readonly Place[] = [[2.6, 0.78, 3.54], [2.6, 0.6, 3.546]];
    let seen: readonly number[] = [];
    await withHome('plain', (home) => Object.assign(home, { items: [basin], sun: { compass: 0, height: 19 } }), async (address) => {
      const picture = await lookAt(page, address, from!, at!);
      seen = (await readPixels(page, picture, [thick!, thin!].map((place) => findPixel(place, from!, at!)!))).map(brightness);
    });
    expect(Math.abs(seen[0]! - seen[1]!)).toBeLessThan(6);
  } finally {
    await browser.close();
  }
});

test('a visitor cannot walk through a table', async () => {
  const browser = await openHidden();
  try {
    const [page, compare] = await Promise.all([browser.newPage({ viewport: SIZE }), browser.newPage()]);
    const walkOn = async (items: readonly object[]): Promise<readonly [start: Buffer, end: Buffer]> => {
      let pictures: readonly Buffer[] = [];
      await withHome('plain', (home) => Object.assign(home, { items }), async (address) => {
        await page.goto(address);
        await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
        const start = await page.screenshot();
        await page.keyboard.down('w');
        await expect.poll(async () => share(start, await page.screenshot())).toBeGreaterThan(0.1);
        let [last, now] = [start, await page.screenshot()];
        while ((await share(last, now)) > 0) [last, now] = [now, await photographStill(page)];
        await page.keyboard.up('w');
        pictures = [start, now];
      });
      return pictures as readonly [Buffer, Buffer];
    };
    const share = async (first: Buffer, second: Buffer): Promise<number> => {
      const { different, total } = await countDifferentPixels(compare, first, second);
      return different / total;
    };
    const [free, blocked, beside] = [await walkOn([]), await walkOn([table([2.4, 2.55], 90)]), await walkOn([table([4.2, 0.8])])];
    expect(await share(free[1], blocked[1])).toBeGreaterThan(0.5);
    expect(await share(free[1], beside[1])).toBeLessThan(0.1);
  } finally {
    await browser.close();
  }
});

test('a sunlit table whose faces are drawn from both sides has no stripes of its own shadow', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 1.5, 2.6], [2.5, 0.75, 1.9]];
    let seen: readonly number[] = [];
    await copyHome('plain', (home) => Object.assign(home, { items: [table([2.5, 1.9])], sun: { compass: 8, height: 14 } }), async (folder) => {
      const file = join(folder, 'models/test-table.glb');
      await writeFile(file, changeMaterials(await readFile(file), (material) => (material['doubleSided'] = true)));
      const served = await serveHome(folder);
      const picture = await lookAt(page, served.address, from!, at!).finally(() => served.close());
      seen = (await readPixels(page, picture, spread(2.3, 2.7, 60).map((x) => findPixel([x, 0.75, 1.9 + (x - 2.5) / 3], from!, at!)!))).map(brightness);
    });
    expect(Math.min(...seen)).toBeGreaterThan(400);
    expect(Math.max(...seen.slice(1).map((light, index) => Math.abs(light - seen[index]!)))).toBeLessThan(6);
  } finally {
    await browser.close();
  }
});
