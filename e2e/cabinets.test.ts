import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { withHome } from './homes.ts';
import { countDifferentPixels, photographStill } from './pictures.ts';

const LAPTOP: BrowserContextOptions = { viewport: { width: 800, height: 450 } };
const PHONE: BrowserContextOptions = { viewport: { width: 402, height: 714 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const FRONTS: Readonly<Record<string, string>> = {
  'a hinged door': '0.5,1.8,0,-0.75',
  'a top drawer': '1.2,1.8,0,-0.62',
  'the drawer under it': '1.2,1.8,0,-0.82',
  'a flap': '1.95,1.8,0,-0.75',
  'a pull-out': '2.4,1.8,0,-0.75',
  'a pair of high doors': '0.65,1.5,0,0.2',
  'a high slatted door': '2.15,1.5,0,0.2',
};
const button = (page: Page) => page.locator('#use');

async function standAt(stand: string, options: BrowserContextOptions, use: (page: Page) => Promise<void>): Promise<void> {
  const browser = await openHidden();
  try {
    await withHome('kitchen', () => {}, async (address) => {
      const page = await browser.newPage(options);
      await page.goto(`${address}/?stand=${stand}`);
      await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
      await use(page);
    });
  } finally {
    await browser.close();
  }
}

for (const [name, stand] of Object.entries(FRONTS)) {
  test(`${name} opens and shuts with a key, and the room looks the same afterwards`, () =>
    standAt(stand, LAPTOP, async (page) => {
      await expect(button(page)).toHaveText('Open (E)');
      const shut = await photographStill(page);
      await page.keyboard.press('e');
      await expect(button(page)).toHaveText('Close (E)');
      await page.waitForTimeout(900);
      const open = await photographStill(page);
      expect((await countDifferentPixels(page, shut, open)).different).toBeGreaterThan(3000);
      await button(page).click();
      await expect(button(page)).toHaveText(/Open/);
      await page.waitForTimeout(900);
      expect((await countDifferentPixels(page, shut, await photographStill(page))).different).toBeLessThan(40);
    }));
}

test('a tap opens a drawer on a phone', () =>
  standAt(FRONTS['a top drawer']!, PHONE, async (page) => {
    await expect(button(page)).toHaveText('Open');
    await page.touchscreen.tap(201, 357);
    await expect(button(page)).toHaveText('Close');
    await button(page).tap();
    await expect(button(page)).toHaveText('Open');
  }));
