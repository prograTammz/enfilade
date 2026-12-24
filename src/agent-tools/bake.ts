import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { serveHome } from './serve.ts';
import { openHidden } from './shot.ts';

declare global {
  var bakeLight: (file: string, rays: number) => Promise<string>;
}

export interface BakedFile {
  readonly out: string;
  readonly bytes: number;
}

export async function bake(home: string, folder: string, files: readonly string[], rays: number): Promise<readonly BakedFile[]> {
  const [served, browser] = await Promise.all([serveHome(home), openHidden()]);
  const saved: BakedFile[] = [];
  try {
    const page = await browser.newPage();
    await page.goto(`${served.address}/bake.html`);
    await page.waitForFunction(() => document.documentElement.dataset['state'] === 'ready');
    for (const file of files) {
      const light = Buffer.from(await page.evaluate(([wanted, amount]) => globalThis.bakeLight(wanted, amount), [file, rays] as const), 'base64');
      const out = join(folder, file);
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, light);
      saved.push({ out, bytes: light.length });
    }
    return saved;
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}
