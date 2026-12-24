import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { TEXTURE_FILES } from '../src/rendering/texture-files.ts';
import { bakeInto, copyHome, lookAt, withoutTrim } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

const RAYS = 64;
const PIXELS = 256;
export const TEXTURE = 'textures/drawn';

export type Paint = (x: number, y: number) => readonly [number, number, number];

export interface Drawn {
  readonly isBaked?: boolean;
  readonly colour?: Paint;
  readonly relief?: Paint;
}

const GREY: Paint = () => [176, 176, 176];
const EVEN: Paint = () => [128, 128, 128];
const FLAT: Paint = () => [128, 128, 255];

async function drawTexture(folder: string, { colour = GREY, relief = FLAT }: Drawn): Promise<void> {
  const save = (paint: Paint, file: string) => sharp(Buffer.from(Array.from({ length: PIXELS * PIXELS }, (_, index) => [...paint((index % PIXELS) / PIXELS, Math.floor(index / PIXELS) / PIXELS)]).flat()), { raw: { width: PIXELS, height: PIXELS, channels: 3 } }).webp({ lossless: true }).toFile(join(folder, file));
  await mkdir(folder, { recursive: true });
  await Promise.all([save(colour, TEXTURE_FILES.colour), save(EVEN, TEXTURE_FILES.roughness), save(relief, TEXTURE_FILES.relief)]);
}

export async function photograph(change: (home: any) => void, from: Place, at: Place, places: readonly Place[], drawn: Drawn = {}): Promise<readonly number[]> {
  const browser = await openHidden();
  try {
    return await copyHome('sunny', withoutTrim(change), async (folder) => {
      await drawTexture(join(folder, TEXTURE), drawn);
      if (drawn.isBaked ?? true) await bakeInto(folder, RAYS);
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        const picture = await lookAt(page, served.address, from, at);
        return (await readPixels(page, picture, places.map((place) => findPixel(place, from, at)!))).map(brightness);
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
}

export function setTime(home: any, time: object): void {
  Object.assign(home, { sun: undefined, sky: undefined, times: [time] });
}
