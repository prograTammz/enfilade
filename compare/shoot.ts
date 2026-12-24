import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { serve } from './serve.ts';

const [who, times, out] = [process.argv[2]!, (process.argv[3] ?? 'day,night').split(','), process.argv[4] ?? 'compare/out'];
const spots = (process.argv[5] ?? '0,1,2,3,4').split(',');
const served = await serve();
const browser = await chromium.launch({ channel: 'chromium' });
await mkdir(out, { recursive: true });
for (const time of times) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (line) => (line.type() === 'error' || line.type() === 'warning') && console.log(line.text().slice(0, 300)));
  page.on('pageerror', (error) => console.log(String(error).slice(0, 400)));
  await page.goto(`${served.address}/${who}/index.html?time=${time}#${spots[0]}`);
  for (const spot of spots) {
    await page.evaluate((wanted) => void (location.hash = wanted), spot);
    await page.waitForFunction((wanted) => document.documentElement.dataset['ready'] === wanted, spot, { timeout: 240_000 });
    await writeFile(`${out}/${who}-${time}-${spot}.png`, await page.screenshot());
    console.log(who, time, spot, await page.evaluate(() => ({ ...document.documentElement.dataset })));
  }
  await page.close();
}
await browser.close();
await served.close();
