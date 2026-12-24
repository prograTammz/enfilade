import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { bake } from '../src/agent-tools/bake.ts';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import type { Compared, Spot } from './in-page/light.ts';
import { changeMaterials, copyHome, lookAt, withHome } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

type InPage = typeof import('./in-page/light.ts');

async function runInPage<Name extends keyof InPage>(fixture: string, change: (home: Record<string, unknown>) => void, name: Name, inputs: Parameters<InPage[Name]>): Promise<Awaited<ReturnType<InPage[Name]>>> {
  const browser = await openHidden();
  let result: Awaited<ReturnType<InPage[Name]>>;
  try {
    const page = await browser.newPage();
    await withHome(fixture, change, async (address) => {
      await page.goto(`${address}/bake.html`);
      await page.waitForFunction(() => document.documentElement.dataset['state'] === 'ready');
      result = (await page.evaluate(
        async ([wanted, values]) => {
          const load = (path: string): Promise<Record<string, (...all: readonly unknown[]) => Promise<unknown>>> => import(path);
          return (await load('/e2e/in-page/light.ts'))[wanted]!(...values);
        },
        [name, inputs] as const,
      )) as typeof result;
    });
  } finally {
    await browser.close();
  }
  return result!;
}

const farthest = ({ wanted, found }: Compared): number => Math.max(...wanted.map((light, index) => Math.abs(found[index]! / light - 1)));

test('a point on a surface gets the light that is painted there', async () => {
  const seen = await runInPage('sunny', () => {}, 'comparePaintedWithPoints', [
    [['room/floor', [1, 0, 1]], ['room/floor', [2.5, 0, 2]], ['room/floor', [4, 0, 3.2]], ['room/wall-0', [1, 0.6, 0]], ['room/wall-0', [2.5, 1.4, 0]], ['room/wall-0', [4, 2.2, 0]]],
    256,
  ]);
  expect(seen.found).toHaveLength(18);
  expect(farthest(seen)).toBeLessThan(0.06);
});

type Rooms = { readonly rooms: object[]; readonly openings: object[] };

function addRooms(home: Record<string, unknown>): void {
  const { rooms, openings } = home as unknown as Rooms;
  rooms.push({ id: 'hallway', outline: [[5.12, 0], [6.62, 0], [6.62, 6], [5.12, 6]], height: 2.7, floor: 'stripes' }, { id: 'store', outline: [[0, 4.05], [5, 4.05], [5, 6], [0, 6]], height: 2.7, floor: 'stripes' });
  openings.splice(1, 1, { id: 'between', kind: 'passage', wall: ['room', 1], at: 2.2, width: 0.8, height: 2.1 }, { id: 'store-door', kind: 'passage', wall: ['store', 1], at: 0.9, width: 0.8, height: 2.1 });
}

const CHAIR = [
  [[0, 0.46, 0], [0, 1, 0]],
  [[0, 0.4, 0], [0, -1, 0]],
  [[0, 0.43, 0.23], [0, 0, 1]],
  [[0, 0.7, -0.22], [0, 0, -1]],
  [[-0.22, 0.2, 0.2], [-1, 0, 0]],
  [[0.22, 0.2, 0.2], [1, 0, 0]],
  [[0.1, 0.8, -0.18], [0.48, 0.6, 0.64]],
  [[-0.1, 0.8, -0.18], [-0.48, 0.6, 0.64]],
] as const;

const placeChair = (room: string, [x, z]: readonly [number, number]): readonly Spot[] => CHAIR.map(([[across, up, back], facing]) => ({ room, place: [x + across, up, z + back], facing }));
const average = (lights: readonly number[]): number => lights.reduce((sum, light) => sum + light, 0) / lights.length;

test('a chair gets the light that really arrives there, and none through a wall', async () => {
  const chairs = { window: ['room', [0.8, 1.8]], middle: ['room', [2.5, 2]], corner: ['room', [0.5, 0.5]], brightSide: ['room', [0.6, 3.75]], darkSide: ['store', [0.6, 4.3]], doorway: ['hallway', [5.5, 2.6]], hallway: ['hallway', [6, 0.6]] } as const;
  const { wanted, found } = await runInPage('sunny', addRooms, 'compareProbesWithPoints', [Object.values(chairs).flatMap(([room, at]) => placeChair(room, at)), 1024]);
  const size = CHAIR.length * 3;
  const light = Object.fromEntries(
    Object.keys(chairs).map((name, index) => {
      const [real, seen] = [wanted.slice(index * size, (index + 1) * size), found.slice(index * size, (index + 1) * size)];
      const errors = real.map((one, part) => Math.abs(seen[part]! - one) / average(real));
      expect(average(errors), name).toBeLessThan(0.05);
      expect(Math.max(...errors), name).toBeLessThan(0.15);
      return [name, average(seen)];
    }),
  );
  expect(light['window']!).toBeGreaterThan(light['hallway']! * 3);
  expect(light['brightSide']!).toBeGreaterThan(light['darkSide']! * 20);
});

const makeMatt = (material: Record<string, unknown>): void => void Object.assign(material['pbrMetallicRoughness'] as object, { roughnessFactor: 1 });

test('the same table is brighter by the window than across the room, and darkest in the hallway', () =>
  copyHome('sunny', (home) => {
    addRooms(home);
    const items = ([['room', [1.9, 1.1]], ['room', [4.3, 1.1]], ['hallway', [6, 2.6]]] as const).map(([room, at], index) => ({ id: `table-${index}`, model: 'test-table', room, at, turn: 90 }));
    Object.assign(home, { items, sun: { compass: 90, height: 40 } });
  }, async (folder) => {
    await cp('homes/fixtures/plain/models', join(folder, 'models'), { recursive: true });
    const table = join(folder, 'models/test-table.glb');
    await writeFile(table, changeMaterials(await readFile(table), makeMatt));
    await writeFile(join(folder, 'light.bin'), await bake(folder, 128));
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      const [from, at]: readonly Place[] = [[0.4, 1.7, 2.6], [5, 0.6, 2.4]];
      const picture = await lookAt(page, served.address, from!, at!);
      const [window, across, hallway] = (await readPixels(page, picture, ([[1.9, 0.75, 1.1], [4.3, 0.75, 1.1], [6, 0.75, 2.6]] as const).map((place) => findPixel(place, from!, at!)!))).map(brightness);
      expect(window!).toBeGreaterThan(across! + 40);
      expect(across!).toBeGreaterThan(hallway! + 40);
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));
