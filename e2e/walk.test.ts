import { expect, test, type Page } from '@playwright/test';
import { chromium, webkit } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { buildItemBlocks } from '../src/physics/solids.ts';
import { loadFurniture } from '../src/runtime/load-furniture.ts';
import { walkThroughOpenings, type WalkReport } from '../src/navigation/scripted-walks.ts';
import { checkHome } from '../src/scene-contract/check-home.ts';
import { countDifferentPixels } from './pictures.ts';

const BROWSERS = { chromium: () => chromium.launch({ channel: 'chromium' }), webkit: () => webkit.launch() };
const HOMES = ['homes/fixtures/plain', 'homes/fixtures/slanted'];

for (const [name, launch] of Object.entries(BROWSERS)) {
  test(`${name} places furniture and ends every scripted walk where Node does`, async () => {
    const browser = await launch();
    try {
      for (const home of HOMES) {
        const served = await serveHome(home);
        const page = await browser.newPage();
        await page.goto(served.address);
        await page.waitForFunction(() => document.documentElement.dataset['state']);
        const text = await readFile(`${home}/home.json`, 'utf8');
        const here = await walkThroughOpenings(checkHome(text).home!);
        const there = await page.evaluate(async (scene) => {
          const load = (path: string): Promise<Record<string, (input: unknown) => unknown>> => import(path);
          const [walks, check] = await Promise.all([load('/src/navigation/scripted-walks.ts'), load('/src/scene-contract/check-home.ts')]);
          return walks['walkThroughOpenings']!((check['checkHome']!(scene) as { home: unknown }).home) as Promise<Record<string, WalkReport>>;
        }, text);
        expect(there).toEqual(here);
        for (const report of Object.values(there)) expect(report).toMatchObject({ walks: 100, snags: [] });
        const { placed } = await loadFurniture(checkHome(text).home!, async (path) => new Blob([await readFile(`${home}/${path}`)]), () => {});
        const blocks = await page.evaluate(async (scene) => {
          const load = (path: string): Promise<Record<string, (...inputs: unknown[]) => unknown>> => import(path);
          const [furniture, solids, files, check] = await Promise.all(['runtime/load-furniture', 'physics/solids', 'page/load', 'scene-contract/check-home'].map((name) => load(`/src/${name}.ts`)));
          const { placed: items } = (await furniture!['loadFurniture']!((check!['checkHome']!(scene) as { home: unknown }).home, files!['loadFile'], () => {})) as { placed: unknown[] };
          return items.flatMap((item) => solids!['buildItemBlocks']!(item));
        }, text);
        expect(placed.length).toBeGreaterThan(0);
        expect(blocks).toEqual(placed.flatMap(buildItemBlocks));
        await Promise.all([page.close(), served.close()]);
      }
    } finally {
      await browser.close();
    }
  });
}

const drawFrames = (page: Page, frames: number): Promise<void> =>
  page.evaluate(async (count) => {
    for (let frame = 0; frame < count; frame += 1) await new Promise(requestAnimationFrame);
  }, frames);

async function photograph(page: Page): Promise<Buffer> {
  await Promise.all([page.waitForTimeout(500), drawFrames(page, 30)]);
  return page.screenshot();
}

test('keys, mouse and trackpad move the view, and letting go stops it', async () => {
  const [served, browser] = await Promise.all([serveHome('homes/fixtures/plain'), openHidden()]);
  try {
    const [page, compare] = await Promise.all([browser.newPage({ viewport: { width: 800, height: 450 } }), browser.newPage()]);
    await page.goto(served.address);
    await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
    const share = async (a: Buffer, b: Buffer): Promise<number> => {
      const { different, total } = await countDifferentPixels(compare, a, b);
      return different / total;
    };
    const steps: readonly (readonly [string, () => Promise<void>])[] = [
      ['walking with W', async () => { await page.keyboard.down('w'); await page.waitForTimeout(500); await page.keyboard.up('w'); }],
      ['turning with an arrow', async () => { await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight'); }],
      ['dragging', async () => { await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(520, 220, { steps: 5 }); await page.mouse.up(); }],
      ['swiping sideways', () => page.mouse.wheel(150, 0)],
      ['swiping forward', () => page.mouse.wheel(0, 120)],
    ];
    let before = await photograph(page);
    for (const [name, act] of steps) {
      await act();
      const after = await photograph(page);
      expect(await share(before, after), name).toBeGreaterThan(0.01);
      before = after;
      expect(await share(before, await photograph(page)), `${name}, then still`).toBeLessThanOrEqual(0.001);
    }
    await page.mouse.move(100, 100);
    before = await photograph(page);
    await page.mouse.move(300, 250);
    expect(await share(before, await photograph(page)), 'moving without pressing').toBeLessThanOrEqual(0.001);
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
});
