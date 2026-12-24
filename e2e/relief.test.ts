import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { TEXTURE_FILES } from '../src/rendering/texture-files.ts';
import { bakeInto, copyHome, lookAt, withoutTrim } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 64;
const PIXELS = 256;
const RIDGES = 4;
const COVERS = 0.8;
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

const inTheShade = (windowSide: 1 | 3, texture: object | null): Change => (home) => {
  home.rooms[0].walls = 'ridged';
  home.materials.push({ id: 'ridged', colour: GREY, roughness: 1, ...(texture ? { texture } : {}) });
  setTime(home, { id: 'cloudy', sky: home.sky });
  home.openings = [
    { id: 'window', kind: 'window', wall: ['room', windowSide], at: 1.2, width: 1.6, height: 2, sill: 0.4 },
    { id: 'front-door', kind: 'door', wall: ['room', 2], at: 0.5, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' },
  ];
};

const RIDGED = { folder: 'textures/ridges', covers: COVERS };
const [EYE, WALL]: readonly [Place, Place] = [[2.5, 1.35, 2], [2.5, 1.35, 0]];
const COLUMNS = 120;
const LINES = spread(1.15, 1.55, 9).flatMap((y) => spread(2.1, 2.9, COLUMNS).map((x): Place => [x, y, 0]));

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const findDetail = (all: readonly number[]): readonly number[] => {
  const half = COLUMNS / RIDGES / 2;
  const lights = Array.from({ length: COLUMNS }, (_, column) => mean(all.filter((_, index) => index % COLUMNS === column)));
  return lights.slice(half, -half).map((light, index) => light - mean(lights.slice(index, index + half * 2)));
};
const multiply = (first: readonly number[], second: readonly number[]): number => mean(first.map((part, index) => part * second[index]!));

test('ridges in the shade are brighter on the side the light comes from', async () => {
  const [left, right] = (await Promise.all([3, 1].map((side) => photograph(inTheShade(side as 1 | 3, RIDGED), EYE, WALL, LINES, 0.5)))).map(findDetail) as [readonly number[], readonly number[]];
  const [ofLeft, ofRight] = [left, right].map((detail) => Math.sqrt(multiply(detail, detail))) as [number, number];
  expect(Math.min(ofLeft, ofRight), 'strength of the relief').toBeGreaterThan(8);
  expect(multiply(left, right) / (ofLeft * ofRight), 'turned around').toBeLessThan(-0.8);
});

test('a smooth wall looks the same with and without a relief picture', async () => {
  const [flat, plain] = await Promise.all([RIDGED, null].map((texture) => photograph(inTheShade(3, texture), EYE, WALL, LINES)));
  flat!.forEach((light, index) => expect(Math.abs(light - plain![index]!)).toBeLessThanOrEqual(6));
});

test('a wall with relief stays even around a bright patch of sun', async () => {
  const [from, at]: readonly [Place, Place] = [[1.6, 1.4, 2], [5, 1.2, 2]];
  const places = spread(0.4, 3.6, 40).flatMap((z) => spread(0.3, 2.4, 26).map((y): Place => [5, y, z])).filter((place) => findPixel(place, from, at));
  const lookWith = (texture: object | null): Promise<readonly number[]> => photograph((home) => {
    inTheShade(3, texture)(home);
    Object.assign(home.openings[0], { width: 0.6, height: 0.5, sill: 1.6 });
    setTime(home, { id: 'evening', sun: { compass: 270, height: 8 } });
  }, from, at, places);
  const [flat, plain] = await Promise.all([lookWith(RIDGED), lookWith(null)]);
  const apart = flat.map((light, index) => Math.abs(light - plain[index]!)).toSorted((a, b) => b - a);
  expect(Math.max(...plain) - Math.min(...plain), 'there is a patch of sun').toBeGreaterThan(200);
  expect(apart[Math.floor(apart.length * 0.01)]!).toBeLessThanOrEqual(8);
});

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
