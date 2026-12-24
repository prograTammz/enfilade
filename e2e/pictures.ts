import type { Page } from '@playwright/test';

export function countDifferentPixels(page: Page, first: Buffer, second: Buffer): Promise<{ readonly different: number; readonly total: number }> {
  return page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (picture) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          return new Uint32Array(context.getImageData(0, 0, bitmap.width, bitmap.height).data.buffer);
        }),
      );
      return { different: a!.length === b!.length ? a!.reduce((sum, pixel, index) => sum + (pixel === b![index] ? 0 : 1), 0) : a!.length, total: a!.length };
    },
    [first.toString('base64'), second.toString('base64')],
  );
}

export type Pixel = readonly [x: number, y: number];

export function readPixels(page: Page, picture: Buffer, pixels: readonly Pixel[]): Promise<readonly (readonly [number, number, number])[]> {
  return page.evaluate(
    async ({ data, wanted }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      const { data: colours } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return wanted.map(([x, y]) => {
        const at = (y * bitmap.width + x) * 4;
        return [colours[at]!, colours[at + 1]!, colours[at + 2]!] as const;
      });
    },
    { data: picture.toString('base64'), wanted: pixels },
  );
}

const FRAMES_UNTIL_SHARP = 60;

export async function photographStill(page: Page): Promise<Buffer> {
  const frames = page.evaluate(async (count) => {
    for (let frame = 0; frame < count; frame += 1) await new Promise(requestAnimationFrame);
  }, FRAMES_UNTIL_SHARP);
  await Promise.all([page.waitForTimeout(500), frames]);
  return page.screenshot();
}
