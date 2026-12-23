// Check 3: can a person walk through a doorway cleanly, every time?
//   npm run check -- walk          Chromium and Playwright's WebKit
//   npm run check -- walk safari   also opens a tab in the real Safari
import { execFile } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { chromium, webkit } from '@playwright/test';
import type { WalkResults } from './walks.ts';

const RESULTS = new URL('../results/', import.meta.url);
const DEEPEST_CONTACT_METRES = 0.01;

type BrowserResult = WalkResults & { readonly browser: string };

async function walkInSafari(site: string): Promise<BrowserResult> {
  const file = new URL('walk-safari.json', RESULTS);
  await rm(file, { force: true });
  await promisify(execFile)('open', ['-a', 'Safari', `${site}/walk/check.html?report=walk-safari`]);
  for (let tries = 0; tries < 60; tries += 1) {
    await wait(500);
    const text = await readFile(file, 'utf8').catch(() => null);
    if (text) return JSON.parse(text) as BrowserResult;
  }
  throw new Error('Safari sent nothing back within 30 seconds');
}

export async function run(site: string, options: readonly string[]): Promise<boolean> {
  const inPlaywright = [chromium, webkit].map(async (type): Promise<BrowserResult> => {
    const browser = await type.launch({ ...(type === chromium && { channel: 'chromium' }) });
    const page = await browser.newPage();
    await page.goto(`${site}/walk/check.html`);
    const results = await page.evaluate(() => window.walkResults);
    await browser.close();
    return { browser: `${type.name()} ${browser.version()}`, ...results };
  });
  const browsers = await Promise.all([...inPlaywright, ...(options.includes('safari') ? [walkInSafari(site)] : [])]);

  const passed =
    browsers.every(({ snags, deepestContactMetres }) => snags === 0 && deepestContactMetres <= DEEPEST_CONTACT_METRES) &&
    new Set(browsers.map(({ fingerprint }) => fingerprint)).size === 1;
  const report = { check: 'walk', passed, machine: cpus()[0]!.model, date: new Date().toISOString(), browsers };
  await writeFile(new URL('walk.json', RESULTS), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  return passed;
}
