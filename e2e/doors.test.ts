import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';

const HOME = 'homes/fixtures/door-ahead';

async function atTheDoor(options: BrowserContextOptions, use: (page: Page) => Promise<void>): Promise<void> {
  const [served, browser] = await Promise.all([serveHome(HOME), openHidden()]);
  try {
    const page = await (browser as Browser).newPage(options);
    await page.goto(served.address);
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    await use(page);
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}

const button = (page: Page) => page.locator('#door');
const middle = (page: Page): readonly [number, number] => [page.viewportSize()!.width / 2, page.viewportSize()!.height / 2];

test('a door opens and closes with a key, a click and its button', () =>
  atTheDoor({ viewport: { width: 800, height: 450 } }, async (page) => {
    await expect(button(page)).toHaveText('Open the door (E)');
    await page.keyboard.press('e');
    await expect(button(page)).toHaveText('Close the door (E)');
    await button(page).click();
    await expect(button(page)).toHaveText('Open the door (E)');
    await page.waitForTimeout(1100);
    await page.mouse.click(...middle(page));
    await expect(button(page)).toHaveText('Close the door (E)');
    await page.keyboard.press('Space');
    await expect(button(page)).toHaveText('Open the door (E)');
  }));

test('dragging across a door does not open it', () =>
  atTheDoor({ viewport: { width: 800, height: 450 } }, async (page) => {
    const [x, y] = middle(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(button(page)).toHaveText('Open the door (E)');
  }));

test('a tap opens the door on a phone, and its button is easy to hit', () =>
  atTheDoor({ viewport: { width: 402, height: 714 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, async (page) => {
    await expect(button(page)).toHaveText('Open the door');
    const { height } = (await button(page).boundingBox())!;
    expect(height).toBeGreaterThanOrEqual(44);
    await page.touchscreen.tap(...middle(page));
    await expect(button(page)).toHaveText('Close the door');
    await button(page).tap();
    await expect(button(page)).toHaveText('Open the door');
  }));
