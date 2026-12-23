import { serveHome } from './serve.ts';
import { openHidden } from './shot.ts';

declare global {
  var bakeHome: (rays: number) => Promise<string>;
}

export async function bake(home: string, rays: number): Promise<Uint8Array> {
  const [served, browser] = await Promise.all([serveHome(home), openHidden()]);
  try {
    const page = await browser.newPage();
    await page.goto(`${served.address}/bake.html`);
    await page.waitForFunction(() => document.documentElement.dataset['state'] === 'ready');
    return Buffer.from(await page.evaluate((wanted) => globalThis.bakeHome(wanted), rays), 'base64');
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}
