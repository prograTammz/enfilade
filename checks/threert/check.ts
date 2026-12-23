// Check 5: does the same room run in ThreeRT?
//   npm run check -- threert /path/to/ThreeRT            a clone, already built with --renderer webgpu
//   npm run check -- threert /path/to/ThreeRT with-fix   the same, saved under another name
import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';

const RESULTS = new URL('../results/', import.meta.url);
const SAMPLE = 'webgpu/target/release/threert-webgpu-sample';

interface Bundler {
  build(options: object): Promise<unknown>;
}

export async function run(site: string, [clone, label]: readonly string[]): Promise<boolean> {
  if (!clone) throw new Error('Say where ThreeRT is: npm run check -- threert /path/to/ThreeRT');
  const { stdout: commit } = await promisify(execFile)('git', ['-C', clone, 'rev-parse', '--short=7', 'HEAD']);
  const name = ['threert', commit.trim(), label].filter(Boolean).join('-');
  const out = join(clone, 'out/enfilade');
  await mkdir(out, { recursive: true });

  // The same bundler and settings that ThreeRT uses for its own sample.
  const { build } = createRequire(join(clone, 'package.json'))('esbuild') as Bundler;
  await build({
    entryPoints: [fileURLToPath(new URL('./main.ts', import.meta.url))],
    outfile: join(out, 'room.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    mainFields: ['module', 'main'],
    logLevel: 'warning',
  });

  const shot = join(out, 'room.png');
  const command = ['--runtime', join(clone, 'out/webgpu/runtime.js'), '--script', join(out, 'room.js'), '--size', '1920x1080@1', '--shot', shot];
  const native = await promisify(execFile)(join(clone, SAMPLE), command, { cwd: clone, timeout: 90_000 }).then(
    ({ stdout, stderr }) => ({ started: true, log: stdout + stderr }),
    (error: { stdout?: string; stderr?: string; message: string }) => ({ started: false, log: `${error.stdout}${error.stderr}` || error.message }),
  );
  const lines = native.log.trim().split('\n');
  const gpuErrors = lines.filter((line) => line.startsWith('[error]')).length;
  // GPU errors repeat for every draw, so each different line is kept once.
  const log = [...new Set(lines)].slice(0, 40);

  let difference = null;
  if (native.started) {
    const picture = new URL(`${name}.png`, RESULTS);
    await copyFile(shot, picture);
    const browser = await chromium.launch({ channel: 'chromium' });
    const page = await browser.newPage();
    await page.goto(site);
    const pictures = await Promise.all([picture, new URL('light-b/before.png', RESULTS)].map((file) => readFile(file, 'base64')));
    difference = await page.evaluate(async (pngs) => {
      const url: string = '/measure/images.ts';
      const { compareImages } = (await import(url)) as typeof import('../measure/images.ts');
      const decode = async (png: string): Promise<ImageData> => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      return compareImages(await decode(pngs[0]!), await decode(pngs[1]!));
    }, pictures);
    await browser.close();
  }

  // Whether the room looks right is still for a person to say, by looking at the picture.
  const passed = native.started && gpuErrors === 0;
  const report = { check: 'threert', commit: commit.trim(), passed, started: native.started, gpuErrors, machine: cpus()[0]!.model, date: new Date().toISOString(), differenceFromBrowser: difference, log };
  await writeFile(new URL(`${name}.json`, RESULTS), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  return passed;
}
