import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { countDifferentPixels, readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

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
