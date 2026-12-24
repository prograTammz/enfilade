import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { changeMaterials, copyHome } from './homes.ts';
import { readPixels, type Pixel } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

const BESIDE_LEGS: readonly Place[] = [[1.89, 0, 2.25], [3.11, 0, 2.25]];
const MIDDLE = [2.5, 1.9];
const AGAINST_THE_WALL = [2.5, 3.6];

async function look(page: Page, address: string, from: Place, at: Place, contact: 'on' | 'off'): Promise<Buffer> {
  const write = ([x, y, z]: Place): string => [x, z, y].join();
  await page.goto(`${address}/?${new URLSearchParams({ from: write(from), look: write(at), contact })}`);
  await expect(page.locator('html')).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
  return page.screenshot();
}

async function readShades(page: Page, address: string, from: Place, at: Place, pixels: readonly Pixel[]): Promise<readonly number[]> {
  const [on, off] = [await look(page, address, from, at, 'on'), await look(page, address, from, at, 'off')];
  const [shaded, plain] = [await readPixels(page, on, pixels), await readPixels(page, off, pixels)];
  return shaded.map((pixel, index) => brightness(pixel) / Math.max(brightness(plain[index]!), 1));
}

async function withPage(use: (page: Page, address: string) => Promise<void>, at = MIDDLE, changeTable = (file: Buffer): Buffer => file): Promise<void> {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await copyHome('plain', (home) => Object.assign(home, { items: [{ id: 'table', model: 'test-table', room: 'main', at, turn: 0 }], sun: { compass: 180, height: 80 } }), async (folder) => {
      const file = join(folder, 'models/test-table.glb');
      await writeFile(file, changeTable(await readFile(file)));
      const served = await serveHome(folder);
      await use(page, served.address).finally(() => served.close());
    });
  } finally {
    await browser.close();
  }
}

const cutAllAway = (material: Record<string, unknown>): void => void Object.assign(material, { alphaMode: 'MASK', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0] } });

const VIEW: readonly [Place, Place] = [[2.5, 1.6, 3.8], [2.5, 0.1, 2.1]];
const shadeAt = (page: Page, address: string, places: readonly Place[]): Promise<readonly number[]> => readShades(page, address, ...VIEW, places.map((place) => findPixel(place, ...VIEW)!));

test('the floor darkens beside the table legs, and nowhere else', () =>
  withPage(async (page, address) => {
    const shades = await shadeAt(page, address, [...BESIDE_LEGS, [0.9, 0, 3], [4.2, 0, 3]]);
    expect(Math.max(...shades.slice(0, 2))).toBeLessThan(0.92);
    expect(Math.min(...shades.slice(2))).toBeGreaterThan(0.98);
  }));

test('parts that are cut away by a picture shade nothing', () =>
  withPage(
    async (page, address) => expect(Math.min(...(await shadeAt(page, address, BESIDE_LEGS)))).toBeGreaterThan(0.98),
    MIDDLE,
    (file) => changeMaterials(file, cutAllAway),
  ));

test('a wall seen from the side has no dark edge where a table hides it', () =>
  withPage(async (page, address) => {
    const [from, at]: readonly Place[] = [[0.7, 1.55, 3.75], [2.2, 0.7, 3.95]];
    const wall = spread(0.2, 0.6, 9).flatMap((up) => spread(1.6, 2.1, 26).map((east): Place => [east, up, 4]));
    const shades = await readShades(page, address, from!, at!, wall.map((place) => findPixel(place, from!, at!)!));
    expect(Math.min(...shades)).toBeGreaterThan(0.65);
    expect(Math.min(...shades)).toBeLessThan(0.92);
  }, AGAINST_THE_WALL));

test('the shading stays put on the floor while the visitor walks', () =>
  withPage(async (page, address) => {
    const at: Place = [2.5, 0.1, 2.1];
    const steps: readonly Place[] = [[2.5, 1.6, 3.8], [2.51, 1.6, 3.78], [2.52, 1.6, 3.76]];
    const besideLegs = [1.84, 3.16].flatMap((x) => spread(x - 0.05, x + 0.05, 12).flatMap((east) => spread(2.0, 2.4, 25).map((south): Place => [east, 0, south])));
    const shades: (readonly number[])[] = [];
    for (const from of steps) shades.push(await readShades(page, address, from, at, besideLegs.map((place) => findPixel(place, from, at)!)));
    const changes = besideLegs.map((_, index) => shades.map((shade) => shade[index]!)).map((seen) => Math.max(...seen) - Math.min(...seen)).sort((a, b) => a - b);
    expect(changes[Math.floor(changes.length * 0.9)]).toBeLessThan(0.03);
  }));
