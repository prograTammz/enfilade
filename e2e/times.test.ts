import { expect, test, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome } from './homes.ts';
import { photographStill, readPixels, type Pixel } from './pictures.ts';
import { brightness, SIZE, spread } from './places.ts';

test.describe.configure({ timeout: 300_000 });

const EYE_SECONDS = 3;
const TIMES = ['Morning', 'Afternoon', 'Night'];
const GRID: readonly Pixel[] = spread(20, SIZE.width - 20, 48).flatMap((x) => spread(20, SIZE.height - 20, 27).map((y): Pixel => [Math.round(x), Math.round(y)]));

function giveTimes(home: Record<string, unknown>): void {
  const { sky } = home;
  Object.assign(home, {
    items: [{ id: 'curtain', room: 'room', at: [0.06, 3.2], turn: -90, make: { kind: 'curtain', width: 0.4, height: 2.6, material: 'linen', rail: 'trim', closes: { to: 1.2, stays: 'left', lets: 0.25 } } }],
    materials: [...(home['materials'] as object[]), { id: 'linen', colour: '#e8e2d6', roughness: 0.9 }],
    sun: undefined,
    sky: undefined,
    lamps: [{ id: 'ceiling', room: 'room', at: [2.5, 2], height: 2.5, lumens: 900, kelvin: 3000 }],
    times: [{ id: 'morning', sun: { compass: 285, height: 38 } }, { id: 'afternoon', sun: { compass: 250, height: 25 }, sky }, { id: 'night' }],
  });
}

function addCorner(home: Record<string, unknown>): void {
  giveTimes(home);
  (home['lamps'] as object[]).push({ id: 'corner', room: 'room', at: [4.4, 3.4], height: 1.2, lumens: 300, kelvin: 2700 });
}

async function openAt(page: Page, address: string, time: string): Promise<void> {
  await page.goto(`${address}/?${new URLSearchParams({ time: time.toLowerCase(), stand: [1.3, 3.2, Math.PI / 2, 0].join() })}`);
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready', { timeout: 40_000 });
  await expect(page.locator('#use')).toHaveText('Close (E)');
  await page.keyboard.press('e');
  await expect(page.locator('#use')).toHaveText('Open (E)');
  await page.keyboard.press('l');
  await page.keyboard.press('l');
  await expect(page.locator('#guide')).toBeHidden();
}

async function measureLight(page: Page): Promise<readonly number[]> {
  await page.waitForTimeout(EYE_SECONDS * 1000);
  return (await readPixels(page, await photographStill(page), GRID)).map(brightness);
}

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const difference = (first: readonly number[], second: readonly number[]): number => mean(first.map((light, index) => Math.abs(light - second[index]!)));

test('the time of day changes without loading anything, and looks as if it had been that time from the start', () =>
  copyHome('sunny', giveTimes, async (folder) => {
    await bakeInto(folder, 32);
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      const fromStart = new Map<string, readonly number[]>();
      for (const time of TIMES) {
        await openAt(page, served.address, time);
        fromStart.set(time, await measureLight(page));
      }
      for (const [index, time] of TIMES.entries()) expect(difference(fromStart.get(time)!, fromStart.get(TIMES[(index + 1) % TIMES.length]!)!), `${time} looks different`).toBeGreaterThan(5);

      const asked: string[] = [];
      page.on('request', (request) => void (request.url().startsWith('http') && asked.push(request.url())));
      const switchTo = async (time: string): Promise<void> => {
        await page.keyboard.press('l');
        await page.getByRole('button', { name: time }).click();
        await expect(page.getByRole('button', { name: time })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#panel button[aria-pressed=true]')).toHaveCount(1);
        await page.keyboard.press('l');
      };
      for (const time of ['Morning', 'Afternoon', 'Night', 'Afternoon']) {
        await switchTo(time);
        expect(difference(fromStart.get(time)!, await measureLight(page)), time).toBeLessThan(1.5);
        await expect(page.locator('#use')).toHaveText('Open (E)');
      }
      expect(asked).toEqual([]);
      expect(new URL(page.url()).searchParams.get('time')).toBe('afternoon');
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));

test('lamps follow the time of day, but one switched by hand stays as it is', () =>
  copyHome('sunny', addCorner, async (folder) => {
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      await openAt(page, served.address, 'Morning');
      await page.keyboard.press('l');
      const [ceiling, corner] = ['Ceiling', 'Corner'].map((name) => page.getByRole('switch', { name })) as [ReturnType<Page['locator']>, ReturnType<Page['locator']>];
      const expectOn = async (isCeilingOn: boolean, isCornerOn: boolean): Promise<void> => {
        await expect(ceiling).toHaveAttribute('aria-checked', String(isCeilingOn));
        await expect(corner).toHaveAttribute('aria-checked', String(isCornerOn));
      };
      await expectOn(false, false);
      await page.getByRole('button', { name: 'Night' }).click();
      await expectOn(true, true);
      await corner.click();
      await expectOn(true, false);
      await page.getByRole('button', { name: 'Morning' }).click();
      await expectOn(false, false);
      await page.getByRole('button', { name: 'Night' }).click();
      await expectOn(true, false);
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));
