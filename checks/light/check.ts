// Check 2: can baked light cope with a moved sofa?
//   npm run check -- light a          measures one method, three times
//   npm run check -- light reference  only takes the reference pictures
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { chromium, type Page } from '@playwright/test';
import { VIEWS } from '../room/room.ts';
import { movePassed } from './pass.ts';

const RESULTS = new URL('../results/', import.meta.url);
const RUNS = 3;

async function open(page: Page, site: string, method: string): Promise<void> {
  await page.goto(`${site}/light/?method=${method}&still`);
  await page.waitForSelector('html[data-ready]', { timeout: 60_000 });
}

export async function run(site: string, [method = '']: readonly string[]): Promise<boolean> {
  // A visible window: check 1 showed that hidden ones are capped at 60 fps.
  const browser = await chromium.launch({ channel: 'chromium', headless: false });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
  });

  let strayInputs = 0;
  await page.exposeFunction('countInput', () => (strayInputs += 1));
  await page.addInitScript(() => {
    const count = (window as unknown as { countInput(): void }).countInput;
    for (const type of ['wheel', 'pointerdown', 'keydown']) addEventListener(type, () => count(), { capture: true, passive: true });
  });

  const pictures = new URL(`light-${method}/`, RESULTS);
  await mkdir(pictures, { recursive: true });
  const photograph = async (name: string): Promise<void> => {
    const picture = await page.screenshot({ style: '#move { visibility: hidden }' });
    await writeFile(new URL(`${name}.png`, pictures), picture);
  };

  await open(page, site, method);
  await photograph('before');
  await page.evaluate(() => window.lightCheck.moveSofa());
  for (const view of Object.keys(VIEWS) as (keyof typeof VIEWS)[]) {
    await page.evaluate((name) => window.lightCheck.look(name), view);
    await photograph(`after-${view}`);
  }

  const moves = [];
  if (method !== 'reference') {
    await open(page, site, method);
    for (let i = 0; i < RUNS; i += 1) moves.push(await page.evaluate(() => window.lightCheck.measureMove()));
  }

  const passed = moves.every(({ settledMs, frames }) => movePassed({ settledMs, longestFrameMs: frames.longestMs }));
  const report = {
    check: 'light',
    method,
    passed: method === 'reference' ? null : passed,
    machine: cpus()[0]!.model,
    browser: `chromium ${browser.version()}`,
    date: new Date().toISOString(),
    moves,
    strayInputs,
    problems: [...new Set(problems)],
  };
  await browser.close();
  await writeFile(new URL(`light-${method}.json`, RESULTS), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  return passed;
}
