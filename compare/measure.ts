import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { build } from 'vite';

interface Picture {
  readonly planned: number;
  sent: number;
  done: number;
}

const ENGINE = resolve(import.meta.dirname, '..');
const OUT = join(import.meta.dirname, 'dist');
const TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', glb: 'model/gltf-binary', wasm: 'application/wasm' };
const [who, time, times] = [process.argv[2]!, process.argv[3] ?? 'late-afternoon', Number(process.argv[4] ?? 3)];
const isOurs = who === 'enfilade';

await build({ root: isOurs ? ENGINE : import.meta.dirname, configFile: false, logLevel: 'error', build: { outDir: join(OUT, who), emptyOutDir: true, target: 'esnext', rolldownOptions: { input: isOurs ? join(ENGINE, 'index.html') : join(import.meta.dirname, who, 'index.html') } } });
let [code, data] = [0, 0];
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
  const file = path.startsWith('/home/') ? join(ENGINE, 'homes/apartment', path.slice(6)) : path.startsWith('/shared/') ? join(import.meta.dirname, path) : join(OUT, who, path === '/' ? 'index.html' : path);
  const content = await readFile(file).catch(() => null);
  const kind = file.slice(file.lastIndexOf('.') + 1);
  const isText = ['html', 'js', 'css', 'json', 'wasm'].includes(kind);
  const body = content && isText ? gzipSync(content) : content;
  if (['html', 'js', 'css', 'wasm'].includes(kind)) code += body?.length ?? 0;
  else data += body?.length ?? 0;
  response.writeHead(content ? 200 : 404, { 'content-type': TYPES[kind] ?? 'application/octet-stream', 'cache-control': 'no-store', ...(content && isText ? { 'content-encoding': 'gzip' } : {}) });
  response.end(body ?? 'Not found');
});
await new Promise<void>((done) => void server.listen(0, '127.0.0.1', done));
const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/${isOurs ? '' : `${who}/index.html`}?speed&time=${time}`;

const isLoadOnly = times === 0;
for (let round = 0; round < Math.max(times, 1); round += 1) {
  [code, data] = [0, 0];
  const browser = await chromium.launch({ channel: 'chromium', headless: isLoadOnly });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    const pictures: Picture[] = [];
    let current: Picture | null = null;
    const submit = GPUQueue.prototype.submit;
    GPUQueue.prototype.submit = function (...all) {
      submit.apply(this, all);
      const mine = current;
      if (!mine) return;
      mine.sent = performance.now();
      void this.onSubmittedWorkDone().then(() => (mine.done = Math.max(mine.done, performance.now())));
    };
    const ask = globalThis.requestAnimationFrame.bind(globalThis);
    globalThis.requestAnimationFrame = (use) => ask((planned) => {
      const mine = { planned, sent: 0, done: 0 };
      pictures.push(mine);
      current = mine;
      use(planned);
      current = null;
    });
    Object.assign(globalThis, { pictures });
  });
  const waitFor = (name: string) => page.waitForFunction((flag) => document.documentElement.dataset[flag], name, { timeout: 240_000, polling: 20 });
  await page.goto(address.replace('?speed&', '?'));
  await page.bringToFront();
  await waitFor(isOurs ? 'state' : 'first');
  const [codeSent, dataSent] = [code, data];
  const { first, bake } = await page.evaluate(() => ({ first: Number(document.documentElement.dataset['first'] ?? performance.now()), bake: Number(document.documentElement.dataset['bake'] ?? 0) }));
  if (isLoadOnly) {
    console.log(JSON.stringify({ who, time, firstPicture: Math.round(first - bake), light: bake, codeMB: +(codeSent / 1e6).toFixed(2), dataMB: +(dataSent / 1e6).toFixed(1) }));
    await browser.close();
    break;
  }
  await page.goto(address);
  await waitFor(isOurs ? 'state' : 'speed');
  const pictures = await page.evaluate(() => (globalThis as unknown as { readonly pictures: readonly Picture[] }).pictures);
  const start = pictures.find(({ sent }) => sent)!.planned;
  const all = pictures.filter(({ done, planned }) => done && planned > start + 2500);
  const sorted = (list: readonly number[]): readonly number[] => list.toSorted((a, b) => a - b);
  const gaps = sorted(all.slice(1).map(({ done }, index) => done - all[index]!.done));
  const work = sorted(all.map(({ sent, done }) => done - sent));
  console.log(JSON.stringify({ who, time, perSecond: +(((all.length - 1) * 1000) / (all.at(-1)!.done - all[0]!.done)).toFixed(1), longest: +gaps.at(-1)!.toFixed(1), over12: gaps.filter((gap) => gap > 12.5).length, of: gaps.length, work: +work[Math.floor(work.length / 2)]!.toFixed(1), firstPicture: Math.round(first - bake), light: bake, codeMB: +(codeSent / 1e6).toFixed(2), dataMB: +(dataSent / 1e6).toFixed(1) }));
  await browser.close();
}
server.close();
