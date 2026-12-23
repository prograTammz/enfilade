import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { countDifferentPixels } from './pictures.ts';

type Finger = { readonly id: number; readonly x: number; readonly y: number };

const PHONE = { width: 402, height: 714 };
const EDGES = { top: 62, bottom: 34, left: 0, right: 0 };

async function onAPhone(use: (page: Page, compare: Page, devtools: CDPSession) => Promise<void>): Promise<void> {
  const [served, browser] = await Promise.all([serveHome('homes/fixtures/plain'), openHidden()]);
  try {
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const [page, compare] = await Promise.all([context.newPage(), context.newPage()]);
    const devtools = await context.newCDPSession(page);
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: EDGES });
    await page.bringToFront();
    await page.goto(served.address);
    await use(page, compare, devtools);
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}

const isReady = (page: Page): Promise<void> => expect(page.locator('html')).toHaveAttribute('data-state', 'ready');

test('two thumbs walk and look together, and the page never scrolls or zooms', () =>
  onAPhone(async (page, compare, devtools) => {
    await isReady(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
    const share = async (a: Buffer, b: Buffer): Promise<number> => {
      const { different, total } = await countDifferentPixels(compare, a, b);
      return different / total;
    };
    const photograph = async (): Promise<Buffer> => {
      await page.waitForTimeout(600);
      return page.screenshot();
    };
    const drag = async (from: readonly Finger[], to: readonly Finger[]): Promise<void> => {
      await send('touchStart', [...from]);
      for (let step = 1; step <= 8; step += 1) {
        const part = step / 8;
        await send('touchMove', from.map(({ id, x, y }, index) => ({ id, x: x + (to[index]!.x - x) * part, y: y + (to[index]!.y - y) * part })));
        await page.waitForTimeout(30);
      }
    };

    await expect(page.locator('#guide')).toContainText('Left thumb');
    const first = await photograph();
    await drag([{ id: 1, x: 80, y: 560 }, { id: 2, x: 320, y: 560 }], [{ id: 1, x: 80, y: 500 }, { id: 2, x: 220, y: 560 }]);
    await expect(page.locator('#stick')).toBeVisible();
    await expect(page.locator('#guide')).toBeHidden();
    await send('touchEnd', []);
    await expect(page.locator('#stick')).toBeHidden();
    const moved = await photograph();
    expect(await share(first, moved)).toBeGreaterThan(0.05);
    expect(await share(moved, await photograph()), 'still after lifting both thumbs').toBeLessThanOrEqual(0.001);

    await drag([{ id: 1, x: 180, y: 300 }, { id: 2, x: 220, y: 340 }], [{ id: 1, x: 40, y: 120 }, { id: 2, x: 370, y: 600 }]);
    await send('touchEnd', []);
    for (const _ of [1, 2]) await page.touchscreen.tap(300, 400);
    const place = await page.evaluate(() => ({ x: scrollX, y: scrollY, zoom: visualViewport!.scale, top: visualViewport!.offsetTop }));
    expect(place).toEqual({ x: 0, y: 0, zoom: 1, top: 0 });
  }));

test('buttons are big enough and clear of the screen edges', () =>
  onAPhone(async (page) => {
    await isReady(page);
    const buttons = await page.locator('button:visible').all();
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      const { x, y, width, height } = (await button.boundingBox())!;
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
      expect(x).toBeGreaterThanOrEqual(EDGES.left + 8);
      expect(y).toBeGreaterThanOrEqual(EDGES.top + 8);
      expect(x + width).toBeLessThanOrEqual(PHONE.width - EDGES.right - 8);
      expect(y + height).toBeLessThanOrEqual(PHONE.height - EDGES.bottom - 8);
    }
    await page.locator('#help').tap();
    await expect(page.locator('#guide')).toBeHidden();
    await page.locator('#help').tap();
    await expect(page.locator('#guide')).toBeVisible();
  }));

test('the walk starts only when everything is ready, with progress until then', async () => {
  const [served, browser] = await Promise.all([serveHome('homes/fixtures/plain'), openHidden()]);
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    await page.addInitScript(() => {
      const seen: { value: number; covered: boolean; help: boolean }[] = [];
      Object.assign(globalThis, { seen });
      new MutationObserver(() => {
        const bar = document.querySelector('progress');
        const cover = document.querySelector('#cover');
        if (bar && cover) seen.push({ value: bar.value, covered: !cover.classList.contains('lifted'), help: !document.querySelector<HTMLElement>('#help')!.hidden });
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    let letThrough = (): void => {};
    const held = new Promise<void>((resolve) => (letThrough = resolve));
    await page.route('**/home/home.json', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(served.address, { waitUntil: 'commit' });
    await page.waitForTimeout(1000);
    await page.keyboard.press('w');
    await expect(page.locator('#progress')).toBeVisible();
    await expect(page.locator('#help')).toBeHidden();
    letThrough();
    await isReady(page);
    const seen = await page.evaluate(() => (globalThis as unknown as { seen: { value: number; covered: boolean; help: boolean }[] }).seen);
    const values = seen.map(({ value }) => value);
    expect(values).toEqual(values.toSorted((a, b) => a - b));
    expect(new Set(values).size).toBeGreaterThan(3);
    for (const { value, covered, help } of seen) if (!covered || help) expect(value).toBe(1);
    await expect(page.locator('#progress')).toBeHidden();
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
});
