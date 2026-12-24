import { chromium, type Browser } from '@playwright/test';
import { serveHome } from './serve.ts';

export interface ShotOptions {
  readonly from: string;
  readonly look: string;
  readonly width: number;
  readonly height: number;
  readonly time?: string;
}

const LONGEST_WAIT_MS = 60_000;

export const openHidden = (): Promise<Browser> => chromium.launch({ channel: 'chromium' });

export async function takeShot(home: string, { from, look, width, height, time }: ShotOptions): Promise<Buffer> {
  const [served, browser] = await Promise.all([serveHome(home), openHidden()]);
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const mistakes: string[] = [];
    page.on('pageerror', (error) => mistakes.push(error.message));
    page.on('console', (line) => {
      if (line.type() === 'error' && !/websocket|\[vite\]|vite server/i.test(line.text())) mistakes.push(line.text());
    });
    await page.goto(`${served.address}/?${new URLSearchParams({ from, look, ...(time === undefined ? {} : { time }) })}`);
    const state = await page.waitForFunction(() => document.documentElement.dataset['state'], null, { timeout: LONGEST_WAIT_MS });
    if ((await state.jsonValue()) === 'failed') mistakes.push((await page.textContent('#message')) ?? 'The page failed');
    if (mistakes.length > 0) throw new Error(mistakes.join('\n'));
    return await page.screenshot();
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}
