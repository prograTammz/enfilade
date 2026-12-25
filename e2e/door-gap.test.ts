import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome, lookAt } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, type Place } from './places.ts';

test.describe.configure({ timeout: 180_000 });

interface Loose {
  readonly rooms: { floor: string }[];
  readonly openings: object[];
  readonly sun?: object;
  readonly sky?: object;
}

function addHallway(home: Record<string, unknown>): void {
  const { rooms, openings, sun, sky } = home as unknown as Loose;
  rooms[0]!.floor = 'plaster';
  rooms.push({ id: 'hallway', outline: [[5.12, 0], [7.12, 0], [7.12, 4], [5.12, 4]], height: 2.7, floor: 'plaster' } as { floor: string });
  openings.splice(1, 1, { id: 'door', kind: 'door', wall: ['room', 1], at: 1.8, width: 0.9, height: 2.1, hinge: 'start', swing: 'in', gap: 0.012 });
  Object.assign(home, { items: [], lamps: [{ id: 'lamp', room: 'hallway', at: [6.2, 1], height: 2, lumens: 800, kelvin: 2700 }], times: [{ id: 'day', sun, sky, on: [] }, { id: 'night', on: ['lamp'] }] });
  delete home['sun'];
  delete home['sky'];
}

test('light creeps under a door with a gap, from either side, and fades over the floor', () =>
  copyHome('sunny', addHallway, async (folder) => {
    await bakeInto(folder, 64);
    const browser = await openHidden();
    const lookBehind = async (time: string, from: Place, at: Place, along: readonly number[]): Promise<readonly number[]> => {
      const served = await serveHome(folder);
      const page = await browser.newPage({ viewport: SIZE });
      const places = along.map((x): Place => [x, 0, 2.25]);
      try {
        return (await readPixels(page, await lookAt(page, served.address, from, at, [], time), places.map((place) => findPixel(place, from, at)!))).map(brightness);
      } finally {
        await Promise.all([page.close(), served.close()]);
      }
    };
    const byDay = () => lookBehind('day', [6, 0.7, 2.3], [5.1, 0, 2.25], [5.06, 5.1, 5.16, 5.3, 5.6]);
    const atNight = () => lookBehind('night', [4, 0.7, 2.3], [4.9, 0, 2.25], [4.985, 4.95, 4.88, 4.75, 4.4]);
    try {
      for (const seen of [await byDay(), await atNight()]) {
        expect(seen[0]).toBeGreaterThan(40);
        expect(seen).toEqual(seen.toSorted((a, b) => b - a));
        expect(seen.at(-1)).toBeLessThan(seen[0]! / 8);
      }
      const file = join(folder, 'home.json');
      await writeFile(file, (await readFile(file, 'utf8')).replace(',"gap":0.012', ''));
      for (const seen of [await byDay(), await atNight()]) expect(Math.max(...seen)).toBe(0);
    } finally {
      await browser.close();
    }
  }));
