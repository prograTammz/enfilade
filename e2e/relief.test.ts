import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { TEXTURE_FILES } from '../src/rendering/texture-files.ts';
import { bakeInto, copyHome, lookAt, withoutTrim } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 64;
const PIXELS = 256;
const RIDGES = 4;
const GREY = '#b0b0b0';

type Change = (home: any) => void;

async function drawTexture(folder: string, steepness: number): Promise<void> {
  const paint = (colourAt: (x: number) => readonly [number, number, number]) => sharp(Buffer.from(Array.from({ length: PIXELS * PIXELS }, (_, index) => [...colourAt(index % PIXELS)]).flat()), { raw: { width: PIXELS, height: PIXELS, channels: 3 } }).webp({ lossless: true });
  const leanAt = (x: number): readonly [number, number, number] => {
    const lean = steepness * Math.sin((x / PIXELS) * RIDGES * 2 * Math.PI);
    return [lean, 0, Math.sqrt(1 - lean * lean)].map((part) => Math.round((part * 0.5 + 0.5) * 255)) as [number, number, number];
  };
  await mkdir(folder, { recursive: true });
  await Promise.all([
    paint(() => [176, 176, 176]).toFile(join(folder, TEXTURE_FILES.colour)),
    paint(() => [128, 128, 128]).toFile(join(folder, TEXTURE_FILES.roughness)),
    paint(leanAt).toFile(join(folder, TEXTURE_FILES.relief)),
  ]);
}

async function photograph(change: Change, from: Place, at: Place, places: readonly Place[], steepness = 0): Promise<readonly number[]> {
  const browser = await openHidden();
  try {
    return await copyHome('sunny', withoutTrim(change), async (folder) => {
      await drawTexture(join(folder, 'textures/ridges'), steepness);
      await bakeInto(folder, RAYS);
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

function setTime(home: any, time: object): void {
  Object.assign(home, { sun: undefined, sky: undefined, times: [time] });
}

test('large furniture and walls get equally much light from a warm lamp and from a neutral one', async () => {
  const [from, at]: readonly [Place, Place] = [[2.5, 1.5, 3.4], [2.5, 0.6, 0.6]];
  const shareWith = async (kelvin: number): Promise<number> => {
    const lights = await photograph((home) => {
      setTime(home, { id: 'night' });
      home.rooms[0].walls = 'grey';
      home.openings = home.openings.filter(({ kind }: { kind: string }) => kind === 'door');
      home.materials.push({ id: 'grey', colour: GREY, roughness: 1 });
      home.items = [{ id: 'cabinet', make: { kind: 'basin', width: 1.6, depth: 0.6, tall: 1, material: 'grey', cabinet: 'grey', metal: 'grey' }, room: 'room', at: [2.5, 0.31], turn: 0, height: 0 }];
      home.lamps = [{ id: 'lamp', room: 'room', at: [2.5, 2.6], height: 2.2, lumens: 1500, kelvin }];
    }, from, at, [[2.3, 0.4, 0.62], [2.7, 0.4, 0.62], [0.6, 0.6, 0], [4.4, 0.6, 0]]);
    return (lights[0]! + lights[1]!) / (lights[2]! + lights[3]!);
  };
  const [warm, neutral] = await Promise.all([shareWith(2700), shareWith(6500)]);
  expect(Math.abs(warm / neutral - 1), `${warm} and ${neutral}`).toBeLessThan(0.03);
});
