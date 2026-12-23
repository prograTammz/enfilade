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
