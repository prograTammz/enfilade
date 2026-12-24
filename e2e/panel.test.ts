import { expect, test, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome } from './homes.ts';
import { photographStill, readPixels, type Pixel } from './pictures.ts';
import { brightness, SIZE, spread, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

const PHONE = { width: 402, height: 714 };
const EDGES = { top: 62, bottom: 34, left: 0, right: 0 };
const EYE_SECONDS = 4;

const ITEMS = [
  { id: 'floor-lamp', make: { kind: 'floor-lamp', tall: 1.6, wide: 0.42, material: 'black', shade: 'linen' }, room: 'room', at: [1.4, 2.8], turn: 0 },
  { id: 'mirror', make: { kind: 'mirror', width: 0.8, tall: 1.6, material: 'silver', frame: 'black' }, room: 'room', at: [2.6, 0.015], turn: 0, height: 0.4 },
];
const MATERIALS = [
  { id: 'black', colour: '#202020', roughness: 0.5 },
  { id: 'linen', colour: '#e8dcc4', roughness: 1 },
  { id: 'silver', colour: '#f0f0f0', roughness: 0.02, metal: true },
  { id: 'polished', colour: '#8a6a4a', roughness: 0.15 },
];

function hangLamps(home: any): void {
  home.rooms[0].floor = 'polished';
  home.materials.push(...MATERIALS);
  Object.assign(home, { sun: undefined, sky: undefined, items: ITEMS, lamps: [{ id: 'bulb', item: 'floor-lamp', lumens: 1500, kelvin: 2700, switch: 'reading-lamp' }], times: [{ id: 'dark', on: [] }, { id: 'late-evening' }] });
}

const isReady = (page: Page): Promise<void> => expect(page.locator('html')).toHaveAttribute('data-state', 'ready');

const GRID: readonly Pixel[] = spread(20, SIZE.width - 20, 48).flatMap((x) => spread(20, SIZE.height - 20, 27).map((y): Pixel => [Math.round(x), Math.round(y)]));

async function measureLight(page: Page): Promise<readonly number[]> {
  await page.keyboard.press('l');
  await expect(page.locator('#panel')).toBeHidden();
  await page.waitForTimeout(EYE_SECONDS * 1000);
  const lights = (await readPixels(page, await photographStill(page), GRID)).map(brightness);
  await page.keyboard.press('l');
  return lights;
}

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const difference = (first: readonly number[], second: readonly number[]): number => mean(first.map((light, index) => Math.abs(light - second[index]!)));

test('lamps turn on and off in the page, and look as if they had been on from the start', async () => {
  const browser = await openHidden();
  try {
    await copyHome('sunny', hangLamps, async (folder) => {
      await bakeInto(folder, 64);
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        await page.goto(served.address);
        await isReady(page);
        await page.keyboard.down('w');
        await page.waitForTimeout(900);
        await page.keyboard.up('w');

        await page.keyboard.press('l');
        await expect(page.locator('#guide')).toBeHidden();
        const [lamp, dark, evening] = [page.getByRole('switch', { name: 'Reading lamp' }), page.getByRole('button', { name: 'Dark' }), page.getByRole('button', { name: 'Late evening' })];
        await expect(page.locator('#panel button')).toHaveCount(3);
        await expect(lamp).toHaveAttribute('aria-checked', 'false');
        await expect(dark).toHaveAttribute('aria-pressed', 'true');
        await expect(evening).toHaveAttribute('aria-pressed', 'false');
        const off = await measureLight(page);

        await lamp.click();
        await expect(lamp).toHaveAttribute('aria-checked', 'true');
        const turnedOn = await measureLight(page);
        expect(difference(off, turnedOn), 'the lamp makes a difference').toBeGreaterThan(60);

        await evening.click();
        await page.waitForURL(/time=late-evening/);
        await isReady(page);
        await expect(evening).toHaveAttribute('aria-pressed', 'true');
        await expect(lamp).toHaveAttribute('aria-checked', 'true');
        expect(difference(turnedOn, await measureLight(page)), 'as if on from the start').toBeLessThan(2);

        await lamp.focus();
        await page.keyboard.press('Space');
        await expect(lamp).toHaveAttribute('aria-checked', 'false');
        expect(difference(off, await measureLight(page)), 'as if off from the start').toBeLessThan(2);
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
});

test('a switch on the wall and a tap on a lamp work too, and the panel shows it', async () => {
  const browser = await openHidden();
  try {
    await copyHome('sunny', hangLamps, async (folder) => {
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        const [place, plate, bulb]: readonly Place[] = [[4, 1.6, 1.6], [5, 1.05, 1.57], [1.4, 1.47, 2.8]];
        const stand = (target: Place): string => [place![0], place![2], Math.atan2(place![0] - target[0], place![2] - target[2]), Math.atan2(target[1] - place![1], Math.hypot(target[0] - place![0], target[2] - place![2]))].join();
        const [use, lamp] = [page.locator('#use'), page.getByRole('switch', { name: 'Reading lamp' })];
        await page.goto(`${served.address}/?${new URLSearchParams({ time: 'dark', stand: stand(plate!) })}`);
        await isReady(page);
        await expect(use).toHaveText('Turn the light on (E)');
        await page.keyboard.press('e');
        await expect(use).toHaveText('Turn the light off (E)');
        await expect(lamp).toHaveAttribute('aria-checked', 'true');
        await page.mouse.click(SIZE.width / 2, SIZE.height / 2);
        await expect(lamp).toHaveAttribute('aria-checked', 'false');

        await page.goto(`${served.address}/?${new URLSearchParams({ time: 'dark', stand: stand(bulb!) })}`);
        await isReady(page);
        await expect(use).toBeHidden();
        await page.mouse.click(SIZE.width / 2, SIZE.height / 2);
        await expect(lamp).toHaveAttribute('aria-checked', 'true');
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
});

test('on a phone the panel stays clear of the edges and the middle, however many lamps there are', async () => {
  const browser = await openHidden();
  try {
    await copyHome('sunny', (home: any) => {
      hangLamps(home);
      home.lamps = Array.from({ length: 14 }, (_, index) => ({ id: `ceiling-lamp-${index}`, room: 'room', at: [1, 1], height: 2.5, lumens: 100, kelvin: 3000 }));
    }, async (folder) => {
      const served = await serveHome(folder);
      try {
        const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: EDGES });
        await page.goto(served.address);
        await isReady(page);
        await page.locator('#lights').tap();
        const { x, y, width, height } = (await page.locator('#panel').boundingBox())!;
        expect(x).toBeGreaterThanOrEqual(EDGES.left + 8);
        expect(y).toBeGreaterThanOrEqual(EDGES.top + 8);
        expect(x + width).toBeLessThanOrEqual(PHONE.width - EDGES.right - 8);
        expect(y + height).toBeLessThanOrEqual(PHONE.height * 0.4 + 1);
        for (const button of await page.locator('#panel button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const last = page.getByRole('switch').last();
        await last.scrollIntoViewIfNeeded();
        await last.tap();
        await expect(last).toHaveAttribute('aria-checked', 'true');
        await page.locator('#help').tap();
        await expect(page.locator('#panel')).toBeHidden();
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
});
