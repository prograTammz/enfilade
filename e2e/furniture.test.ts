import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { copyHome, lookAt, withHome } from './homes.ts';
import { countDifferentPixels, readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

const table = (at: readonly [number, number], turn = 0): object => ({ id: 'table', model: 'test-table', room: 'main', at, turn });

function drawBothSides(model: Buffer): Buffer {
  const end = 20 + model.readUInt32LE(12);
  const words = JSON.parse(model.subarray(20, end).toString());
  for (const material of words.materials) material.doubleSided = true;
  const text = JSON.stringify(words);
  const changed = Buffer.concat([model.subarray(0, 20), Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4)), model.subarray(end)]);
  changed.writeUInt32LE(changed.length, 8);
  changed.writeUInt32LE(Math.ceil(text.length / 4) * 4, 12);
  return changed;
}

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

test('a curtain is seen, and the sun shines through it as if it were not there', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 1.7, 3.6], [2.5, 0.8, 0]];
    const curtain = { id: 'curtain', make: { kind: 'curtain', width: 2, height: 2.5, material: 'tiles', rail: 'tiles' }, room: 'main', at: [2.5, 0.06], turn: 0, height: 0 };
    const places: readonly Place[] = [[2.2, 0, 1.5], [2.5, 0, 1.5], [2.8, 0, 1.6], [2.2, 1.6, 0.06], [2.5, 1.6, 0.06], [2.8, 1.6, 0.06]];
    const look = async (items: readonly object[]): Promise<readonly number[]> => {
      let seen: readonly number[] = [];
      await withHome('plain', (home) => Object.assign(home, { items, sun: { compass: 0, height: 34 } }), async (address) => {
        const picture = await lookAt(page, address, from!, at!);
        seen = (await readPixels(page, picture, places.map((place) => findPixel(place, from!, at!)!))).map(brightness);
      });
      return seen;
    };
    const [without, hung] = [await look([]), await look([curtain])];
    const changes = without.map((value, index) => Math.abs(value - hung[index]!));
    expect(Math.max(...changes.slice(0, 3))).toBeLessThan(3);
    expect(Math.min(...changes.slice(3))).toBeGreaterThan(12);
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
    const walkOn = async (items: readonly object[]): Promise<number> => {
      let share = 0;
      await withHome('plain', (home) => Object.assign(home, { items }), async (address) => {
        await page.goto(address);
        await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
        await page.keyboard.down('w');
        await page.waitForTimeout(1200);
        const first = await page.screenshot();
        await page.waitForTimeout(600);
        const second = await page.screenshot();
        await page.keyboard.up('w');
        const { different, total } = await countDifferentPixels(compare, first, second);
        share = different / total;
      });
      return share;
    };
    expect(await walkOn([])).toBeGreaterThan(0.01);
    expect(await walkOn([table([2.4, 2.55], 90)])).toBeLessThanOrEqual(0.001);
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
      await writeFile(file, drawBothSides(await readFile(file)));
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
