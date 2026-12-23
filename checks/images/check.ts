// Check 1: can we trust automated screenshots?
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import type { GpuReport } from '../gpu.ts';
import { summariseFrames } from '../measure/frames.ts';
import { VIEWS } from '../room/room.ts';
import { imagesPassed } from './pass.ts';

const SPEED_FRAMES = 300;
const RESULTS = new URL('../results/', import.meta.url);

async function openRoom(browser: Browser, site: string, view: string): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`${site}/room/?view=${view}`);
  await page.waitForSelector('html[data-ready]', { timeout: 20_000 });
  return page;
}

/** One browser run: every view, each photographed without the timing readout, which always changes. */
async function photograph(browser: Browser, site: string): Promise<Map<string, Buffer>> {
  const pictures = new Map<string, Buffer>();
  for (const view of Object.keys(VIEWS)) {
    const page = await openRoom(browser, site, view);
    pictures.set(view, await page.screenshot({ style: '#readout { visibility: hidden }' }));
    await page.close();
  }
  return pictures;
}

/** Decoding happens in the browser, so no image library is needed. */
async function differentShare(page: Page, a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(async (pngs) => {
    const url: string = '/measure/images.ts';
    const { compareImages } = (await import(url)) as typeof import('../measure/images.ts');
    const decode = async (png: string): Promise<ImageData> => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height);
    };
    return compareImages(await decode(pngs[0]!), await decode(pngs[1]!)).differentShare;
  }, [a.toString('base64'), b.toString('base64')]);
}

async function readGpu(page: Page): Promise<GpuReport> {
  const gpu = await page.evaluate(async () => {
    const url: string = '/gpu.ts';
    return ((await import(url)) as typeof import('../gpu.ts')).findGpu();
  });
  if (!gpu) throw new Error('This browser has no WebGPU');
  return gpu;
}

async function measureSpeed(browser: Browser, site: string) {
  const page = await openRoom(browser, site, 'main');
  const intervals = await page.evaluate(
    (count) =>
      new Promise<number[]>((resolve) => {
        const times: number[] = [];
        const tick = (now: number): void => {
          times.push(now);
          if (times.length <= count) requestAnimationFrame(tick);
          else resolve(times.slice(1).map((time, i) => time - times[i]!));
        };
        requestAnimationFrame(tick);
      }),
    SPEED_FRAMES,
  );
  const { cpuMs, gpuMs } = await page.evaluate(() => ({ ...document.documentElement.dataset }));
  await page.close();
  return { between: summariseFrames(intervals), cpuMs: Number(cpuMs), gpuMs: gpuMs ? Number(gpuMs) : null };
}

/** Pass "no-window" on a Mac that nobody is logged in to, where a visible browser cannot open. */
export async function run(site: string, options: readonly string[]): Promise<boolean> {
  const channel = options.includes('chrome') ? 'chrome' : 'chromium';
  const open = (headless: boolean): Promise<Browser> => chromium.launch({ channel, headless });

  const first = await open(true);
  const firstPictures = await photograph(first, site);
  await first.close();

  const second = await open(true);
  const secondPictures = await photograph(second, site);

  const page = await openRoom(second, site, 'main');
  const gpu = await readGpu(page);
  const repeats = [];
  for (const [view, picture] of firstPictures) {
    repeats.push({ view, differentShare: await differentShare(page, picture, secondPictures.get(view)!) });
  }
  const controlDifferentShare = await differentShare(page, firstPictures.get('main')!, firstPictures.get('window')!);
  await page.close();

  const hidden = await measureSpeed(second, site);
  const version = second.version();
  await second.close();

  let visible = null;
  if (!options.includes('no-window')) {
    const window = await open(false);
    visible = await measureSpeed(window, site);
    await window.close();
  }

  const result = { gpu, repeats, controlDifferentShare };
  const passed = imagesPassed(result);
  const machine = cpus()[0]!.model;
  const name = `images-${machine.toLowerCase().replaceAll(' ', '-')}-${channel}`;
  await mkdir(new URL(`${name}/`, RESULTS), { recursive: true });
  for (const [view, picture] of firstPictures) await writeFile(new URL(`${name}/${view}.png`, RESULTS), picture);

  const report = { check: 'images', passed, machine, browser: `${channel} ${version}`, date: new Date().toISOString(), ...result, speed: { hidden, visible } };
  await writeFile(new URL(`${name}.json`, RESULTS), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  return passed;
}
