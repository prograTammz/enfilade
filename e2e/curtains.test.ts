import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { readLight, unpackColour } from '../src/rendering/light-file.ts';
import { bakeInto, copyHome, lookAt } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test.describe.configure({ timeout: 180_000 });

const LETS = 0.25;
const PAIR = ['near', 'far'];

function addCurtains(home: Record<string, unknown>): void {
  const curtain = (id: string, z: number, stays: string) => ({ id, room: 'room', at: [0.06, z], turn: -90, make: { kind: 'curtain', width: 0.4, height: 2.6, material: 'linen', rail: 'trim', closes: { to: 1.2, stays, lets: LETS } } });
  (home['rooms'] as { floor: string }[])[0]!.floor = 'plaster';
  Object.assign(home, { items: [curtain('near', 3.2, 'left'), curtain('far', 1.2, 'right')], materials: [...(home['materials'] as object[]), { id: 'linen', colour: '#e8e2d6', roughness: 0.9 }] });
}

const inHome = (use: (page: Page, address: string, folder: string) => Promise<void>): Promise<void> =>
  copyHome('sunny', addCurtains, async (folder) => {
    await bakeInto(folder, 128);
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      await use(await browser.newPage({ viewport: SIZE }), served.address, folder);
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  });

test('shut curtains take away the sun on the floor, and the room keeps some of its light', () =>
  inHome(async (page, address, folder) => {
    const [from, at]: readonly [Place, Place] = [[4.6, 1.7, 3.4], [1.4, 0, 1.8]];
    const floor = spread(0.8, 3.4, 40).map((x): Place => [x, 0, 1.6]);
    const sharpest = async (open: readonly string[]): Promise<number> => {
      const seen = (await readPixels(page, await lookAt(page, address, from, at, open), floor.map((place) => findPixel(place, from, at)!))).map(brightness);
      return Math.max(...seen.slice(1).map((light, index) => Math.max(light / seen[index]!, seen[index]! / light)));
    };
    const [open, shut] = [await sharpest([]), await sharpest(PAIR)];
    expect(open).toBeGreaterThan(1.15);
    expect(shut).toBeLessThan(1.04);

    const { layers } = await readLight(new Uint8Array(await readFile(join(folder, 'light/at-day.bin'))));
    const lightOf = (kind: string): number => layers.find(({ name }) => name === kind)!.texels.reduce((sum, texel) => sum + unpackColour(texel)[1], 0);
    const kept = (lightOf('shut') * LETS) / lightOf('daylight');
    expect(kept).toBeGreaterThan(0.1);
    expect(kept).toBeLessThan(0.4);
  }));

test('a key and a tap pull a curtain shut, and open it again', () =>
  copyHome('sunny', addCurtains, async (folder) => {
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      await page.goto(`${served.address}/?stand=1.3,3.2,${Math.PI / 2},0`);
      const use = page.locator('#use');
      await expect(use).toHaveText('Close (E)', { timeout: 40_000 });
      await page.keyboard.press('e');
      await expect(use).toHaveText('Open (E)');
      await page.waitForTimeout(1500);
      await use.click();
      await expect(use).toHaveText('Close (E)');
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));

test('at night, with only a lamp on, curtains can be open or shut', () =>
  copyHome('sunny', (home) => {
    addCurtains(home);
    Object.assign(home, { lamps: [{ id: 'lamp', room: 'room', at: [2.5, 2], height: 1.6, lumens: 800, kelvin: 2700 }], times: [{ id: 'night', on: ['lamp'] }] });
    delete home['sun'];
    delete home['sky'];
  }, async (folder) => {
    await bakeInto(folder, 64);
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      const from: Place = [4.6, 1.7, 3.4];
      const wall = findPixel([5, 1.2, 1], from, [5, 1.2, 1])!;
      for (const shut of [[], PAIR]) {
        expect(brightness((await readPixels(page, await lookAt(page, served.address, from, [5, 1.2, 1], shut, 'night'), [wall]))[0]!)).toBeGreaterThan(60);
      }
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));
