import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { photographStill, readPixels, type Pixel } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

type Colours = readonly (readonly [number, number, number])[];

const SILVER = { id: 'silver', colour: '#f0f0f0', roughness: 0.02, metal: true };
const RED = { id: 'red', colour: '#d01818', roughness: 0.9 };

async function seePixels(change: (home: any) => void, from: Place, at: Place, pixels: readonly Pixel[], openDoors: readonly string[] = []): Promise<Colours> {
  const browser = await openHidden();
  let colours: Colours = [];
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await withHome('plain', change, async (address) => {
      const picture = await lookAt(page, address, from, at, openDoors);
      colours = await readPixels(page, picture, pixels);
    });
  } finally {
    await browser.close();
  }
  return colours;
}

const see = (change: (home: any) => void, from: Place, at: Place, places: readonly Place[]): Promise<Colours> => seePixels(change, from, at, places.map((place) => findPixel(place, from, at)!));

const isRed = ([red, green, blue]: readonly [number, number, number]): boolean => red > green * 1.6 && red > blue * 1.6;

const MIRROR = { id: 'mirror', make: { kind: 'mirror', width: 1.8, tall: 2, material: 'silver', frame: 'oak' }, room: 'main', at: [2.5, 3.985], turn: 180, height: 0.3 };
const CUPBOARD = { id: 'cupboard', make: { kind: 'basin', width: 0.9, depth: 0.46, tall: 0.9, material: 'red', cabinet: 'red', metal: 'red' }, room: 'main', at: [1.2, 0.23], turn: 0, height: 0 };
const furnish = (home: any): void => void Object.assign(home, { items: [MIRROR, CUPBOARD], materials: [...home.materials, SILVER, RED] });
const behind = (x: number, y: number, z: number): Place => [x, y, 3.978 * 2 - z];

test('a mirror shows a cupboard where a real mirror would', async () => {
  const [middle, left, right, above] = await see(
    furnish,
    [3.3, 1.5, 1.6],
    [2.5, 1.1, 3.97],
    [behind(1.2, 0.5, 0.46), behind(1.2 - 0.7, 0.5, 0.2), behind(1.2 + 0.75, 0.5, 0.46), behind(1.2, 1.4, 0.2)],
  );
  expect([middle!, left!, right!, above!].map(isRed)).toEqual([true, false, false, false]);
});

test('a mirror shows edges sharp, straight and in their place', async () => {
  const [from, at]: readonly Place[] = [[3.3, 1.5, 1.6], [2.5, 1.1, 3.97]];
  const close = 4;
  const edges = [0.2, 0.35, 0.5, 0.65].flatMap((y) => {
    const [[left, leftRow], [right, rightRow]] = [findPixel(behind(1.2 - 0.45, y, 0.46), from!, at!)!, findPixel(behind(1.2 + 0.45, y, 0), from!, at!)!] as const;
    const [first, last] = [Math.min(left, right), Math.max(left, right)];
    const [firstRow, lastRow] = left < right ? [leftRow, rightRow] : [rightRow, leftRow];
    return [[first - close, firstRow], [first + close, firstRow], [last - close, lastRow], [last + close, lastRow]] as const;
  });
  const seen = (await seePixels(furnish, from!, at!, edges)).map(isRed);
  expect(seen).toEqual(edges.map((_, index) => index % 4 === 1 || index % 4 === 2));
});

test('a mirror shows the next room as soon as its door opens', async () => {
  const [from, at]: readonly Place[] = [[2.5, 1.5, 1], [0, 1.25, 1.25]];
  const change = (home: any): void => {
    furnish(home);
    home.openings = home.openings.map((opening: any) => (opening.id === 'between' ? { ...opening, kind: 'door', hinge: 'end', swing: 'out' } : opening));
    home.items = [{ ...MIRROR, at: [0.015, 1.1], turn: -90, make: { ...MIRROR.make, width: 1.5 } }, { ...CUPBOARD, room: 'side', at: [7.88, 2], turn: 90 }];
  };
  const places = [0.35, 0.6].flatMap((y) => [1.9, 2.1].map((z) => findPixel([-7.65, y, z], from!, at!)!));
  const [shut, open] = [await seePixels(change, from!, at!, places), await seePixels(change, from!, at!, places, ['between'])];
  expect(shut.map(isRed)).toEqual(places.map(() => false));
  expect(open.map(isRed)).toEqual(places.map(() => true));
});

test('nothing is built anew when a mirror comes into view', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await page.addInitScript(() => {
      const built: string[] = [];
      const create = GPUDevice.prototype.createRenderPipeline;
      GPUDevice.prototype.createRenderPipeline = function (wanted) {
        built.push(wanted.label ?? '');
        return create.call(this, wanted);
      };
      Object.assign(globalThis, { built });
    });
    const takeBuilt = (): Promise<readonly string[]> => page.evaluate(() => (globalThis as unknown as { built: string[] }).built.splice(0));
    const change = (home: any): void => {
      furnish(home);
      const make = { ...MIRROR.make, width: 1 };
      home.items = [{ ...MIRROR, make, at: [4.985, 3.2], turn: 90 }, { ...MIRROR, id: 'other', make, at: [0.015, 1.1], turn: -90 }, CUPBOARD];
    };
    await withHome('plain', change, async (address) => {
      await page.goto(address);
      await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
      await photographStill(page);
      expect((await takeBuilt()).length).toBeGreaterThan(0);
      for (let turn = 0; turn < 6; turn += 1) {
        await page.mouse.move(200, 360);
        await page.mouse.down();
        await page.mouse.move(700, 360, { steps: 8 });
        await page.mouse.up();
      }
      await photographStill(page);
      expect(await takeBuilt()).toEqual([]);
    });
  } finally {
    await browser.close();
  }
});

test('a window is reflected in a shiny floor below the real one', async () => {
  const under = (x: number, y: number): Place => [x, -y, 0];
  const shine = async (roughness: number): Promise<readonly number[]> =>
    (await see((home) => Object.assign(home, { items: [], materials: [{ id: 'oak', colour: '#402a18', roughness }, home.materials[1]] }), [2.5, 1.2, 3.8], [2.5, 0.2, 1], [under(2.5, 1.6), under(1.2, 1.6), under(3.8, 1.6), under(2.5, 0.6)])).map(brightness);
  const [window, left, right, below] = await shine(0.05);
  expect(Math.min(window! - left!, window! - right!, window! - below!)).toBeGreaterThan(40);
  const rough = await shine(0.9);
  expect(rough[0]! - Math.max(rough[1]!, rough[2]!)).toBeLessThan(20);
});

test('glass is clear, and shines more when seen from the side', async () => {
  const screen = { id: 'screen', make: { kind: 'shower-screen', width: 1.6, tall: 2, material: 'tiles', metal: 'tiles' }, room: 'main', at: [2.5, 2], turn: 0 };
  const look = async (items: readonly object[], from: Place, at: Place): Promise<number> => brightness((await see((home) => Object.assign(home, { items }), from, at, [at]))[0]!);
  const [ahead, wall]: readonly Place[] = [[2.5, 1.2, 3.6], [2.5, 0.5, 0]];
  const [without, through] = [await look([], ahead!, wall!), await look([screen], ahead!, wall!)];
  expect(Math.abs(through / without - 1)).toBeLessThan(0.12);
  const [beside, along]: readonly Place[] = [[4.9, 1.2, 2.25], [2.5, 1.2, 2]];
  const seen = await Promise.all([[], [screen]].map(async (items) => (await see((home) => Object.assign(home, { items }), beside!, along!, [along!]))[0]!));
  expect(Math.hypot(...seen[0]!.map((part, channel) => part - seen[1]![channel]!))).toBeGreaterThan(8);
});
