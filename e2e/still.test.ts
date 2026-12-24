import { expect, test, type Page } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { withHome, withoutTrim } from './homes.ts';
import { findPixel, SIZE, type Place } from './places.ts';

interface Watched {
  readonly frames: { isDrawn: boolean }[];
  readonly pictures: Promise<ImageBitmap>[];
  keepsPictures: boolean;
}

function watchFrames(): void {
  const watched: Watched = { frames: [], pictures: [], keepsPictures: location.search !== '' };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (...all) {
    const latest = watched.frames.at(-1);
    if (latest) latest.isDrawn = true;
    submit.apply(this, all);
  };
  const ask = globalThis.requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame = (use) =>
    ask((now) => {
      const frame = { isDrawn: false };
      watched.frames.push(frame);
      use(now);
      queueMicrotask(() => {
        if (watched.keepsPictures && frame.isDrawn) watched.pictures.push(createImageBitmap(document.querySelector('canvas')!));
      });
    });
  Object.assign(globalThis, { watched });
}

async function withPage(search: string, use: (page: Page) => Promise<void>): Promise<void> {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await page.addInitScript(watchFrames);
    await withHome('plain', withoutTrim(), async (address) => {
      await page.goto(`${address}/${search}`);
      await expect(page.locator('html')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
      await use(page);
    });
  } finally {
    await browser.close();
  }
}

const listFrames = (page: Page): Promise<readonly boolean[]> => page.evaluate(() => (globalThis as unknown as { watched: Watched }).watched.frames.map(({ isDrawn }) => isDrawn));

const settle = (page: Page) =>
  page.waitForFunction(() => {
    const latest = (globalThis as unknown as { watched: Watched }).watched.frames.slice(-20);
    return latest.length === 20 && latest.every(({ isDrawn }) => !isDrawn);
  }, null, { timeout: 5000 });

test('nothing is drawn while the visitor stands still, and walking on draws at once', () =>
  withPage('', async (page) => {
    await settle(page);
    const standing = (await listFrames(page)).length;
    await page.waitForTimeout(500);
    const before = await listFrames(page);
    expect(before.length).toBeGreaterThan(standing + 10);
    expect(before.slice(standing)).not.toContain(true);

    const pressedAt = await page.evaluate(() => new Promise<number>((resolve) => {
      addEventListener('keydown', () => resolve((globalThis as unknown as { watched: Watched }).watched.frames.length), { once: true });
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
    }));
    await page.waitForTimeout(300);
    const walking = (await listFrames(page)).slice(pressedAt);
    expect(walking.indexOf(true)).toBeLessThanOrEqual(3);
    expect(walking.indexOf(true)).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })));
    await settle(page);
    const stopped = (await listFrames(page)).length;
    await page.waitForTimeout(500);
    expect((await listFrames(page)).slice(stopped)).not.toContain(true);
  }));

test('a still picture gets smoother edges, and does not jump', () => {
  const [from, at]: readonly [Place, Place] = [[1.2, 0.5, 3], [2.5, 0.9, 0]];
  const write = ([x, y, z]: Place): string => [x, z, y].join();
  return withPage(`?${new URLSearchParams({ from: write(from), look: write(at) })}`, async (page) => {
    const [left, right] = [findPixel([1.7, 0.9, 0], from, at)!, findPixel([3.3, 0.9, 0], from, at)!];
    const edges = await page.evaluate(async ([[firstX, firstY], [lastX, lastY]]) => {
      const { pictures } = (globalThis as unknown as { watched: Watched }).watched;
      const measure = async (picture: ImageBitmap) => {
        const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
        context.drawImage(picture, 0, 0);
        const columns = Array.from({ length: lastX - firstX }, (_, index) => {
          const middle = Math.round(firstY + ((lastY - firstY) * index) / (lastX - firstX));
          const { data } = context.getImageData(firstX + index, middle - 6, 1, 13);
          const light = Array.from({ length: 13 }, (_, row) => data[row * 4]! + data[row * 4 + 1]! + data[row * 4 + 2]!);
          const [above, below] = [light[0]!, light.at(-1)!];
          return light.map((part) => (part - below) / (above - below));
        });
        const between = columns.flat().filter((part) => part > 0.04 && part < 0.96);
        return { levels: new Set(between.map((part) => Math.round(part * 40))).size, height: columns.reduce((sum, column) => sum + column.reduce((all, part) => all + part, 0), 0) / columns.length };
      };
      return { count: pictures.length, before: await measure(await pictures[0]!), after: await measure(await pictures.at(-1)!) };
    }, [left, right] as const);
    expect(edges.before.levels).toBeLessThan(8);
    expect(edges.after.levels).toBeGreaterThan(edges.before.levels * 3);
    expect(Math.abs(edges.after.height - edges.before.height)).toBeLessThan(0.15);
  });
});
