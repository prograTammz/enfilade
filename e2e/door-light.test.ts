import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome, lookAt, withHome } from './homes.ts';
import { readPixels, type Pixel } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

function addHallway(home: Record<string, unknown>): void {
  const { rooms, openings } = home as unknown as { readonly rooms: object[]; readonly openings: object[] };
  rooms.push({ id: 'hallway', outline: [[5.12, 0], [7.12, 0], [7.12, 4], [5.12, 4]], height: 2.7, floor: 'stripes' });
  openings.splice(1, 1, { id: 'door', kind: 'door', wall: ['room', 1], at: 1.8, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' });
  Object.assign(home, { items: [], sun: { compass: 270, height: 12 } });
}

test('a closed door keeps every trace of the sun out of the room behind it', () =>
  copyHome('sunny', addHallway, async (folder) => {
    await bakeInto(folder, 128);
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      const [from, at]: readonly Place[] = [[5.4, 1.6, 0.4], [7.12, 0.5, 2]];
      const foot = spread(1, 3.4, 40).map((z): Place => [7.12, 0.06, z]);
      const look = async (openDoors: readonly string[]): Promise<readonly number[]> => (await readPixels(page, await lookAt(page, served.address, from!, at!, openDoors), foot.map((place) => findPixel(place, from!, at!)!))).map(brightness);
      const [shut, open] = [await look([]), await look(['door'])];
      expect(Math.min(...shut)).toBeGreaterThan(100);
      expect(Math.max(...shut) / Math.min(...shut)).toBeLessThan(1.12);
      expect(Math.max(...open) / Math.min(...open)).toBeGreaterThan(1.5);
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));

test('nothing fixed to a wall is lit by a sun on the other side of it', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await withHome('sunny', addHallway, async (address) => {
      const [from, at]: readonly [Place, Place] = [[6.4, 1.2, 2.2], [5.12, 0.1, 2.2]];
      const boardTop = [...spread(1.3, 1.7, 30), ...spread(2.8, 3.2, 30)].map((z): Place => [5.127, 0.08, z]);
      const seen = (await readPixels(page, await lookAt(page, address, from, at), boardTop.map((place) => findPixel(place, from, at)!))).map(brightness);
      expect(Math.max(...seen) / Math.min(...seen), String(seen)).toBeLessThan(1.1);
    });
  } finally {
    await browser.close();
  }
});

test('at night only lamps light a home, and a room without one stays dark however long you look', () =>
  copyHome('sunny', (home) => {
    addHallway(home);
    Object.assign(home, { lamps: [{ id: 'lamp', room: 'room', at: [2.5, 2], height: 1.6, lumens: 800, kelvin: 2700 }], times: [{ id: 'evening', on: ['lamp'] }, { id: 'night', on: [] }] });
    delete home['sun'];
    delete home['sky'];
  }, async (folder) => {
    await bakeInto(folder, 128);
    const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
    try {
      const page = await browser.newPage({ viewport: SIZE });
      const pixels = spread(100, 1180, 12).flatMap((x) => spread(100, 620, 8).map((y): Pixel => [Math.round(x), Math.round(y)]));
      const measure = async (from: Place, at: Place, time: string, openDoors: readonly string[] = []): Promise<number> => {
        const seen = (await readPixels(page, await lookAt(page, served.address, from, at, openDoors, time), pixels)).map(brightness);
        return seen.reduce((sum, part) => sum + part, 0) / seen.length;
      };
      const [inRoom, inHallway]: readonly (readonly [Place, Place])[] = [[[0.5, 1.6, 3.6], [5, 1, 1]], [[6.1, 1.6, 2], [6.1, 1.2, 0]]];
      const lit = await measure(...inRoom!, 'evening');
      const found = { lit, besideLit: await measure(...inHallway!, 'evening', ['door']), shut: await measure(...inHallway!, 'evening'), night: await measure(...inRoom!, 'night') };
      expect(lit, JSON.stringify(found)).toBeGreaterThan(200);
      expect(found.besideLit, JSON.stringify(found)).toBeLessThan(lit * 0.75);
      expect(found.besideLit, JSON.stringify(found)).toBeGreaterThan(found.shut);
      expect(Math.max(found.shut, found.night), JSON.stringify(found)).toBeLessThan(20);
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  }));

test('no light comes in around a closed front door', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await withHome('sunny', (home) => Object.assign(home, { items: [] }), async (address) => {
      const [end, top] = [1.4, 2.1];
      for (const [from, at, places] of [
        [[4.2, 1.2, end - 0.002], [5, 1.2, end - 0.002], spread(end - 0.03, end + 0.03, 60).map((z): Place => [5, 1.2, z])],
        [[4.2, 0.3, 1], [5, 0.02, 1], spread(0.001, 0.03, 40).map((y): Place => [5, y, 1])],
        [[4.2, top - 0.002, 1], [5, top - 0.002, 1], spread(top - 0.03, top + 0.03, 60).map((y): Place => [5, y, 1])],
      ] as const) {
        const seen = (await readPixels(page, await lookAt(page, address, from, at), places.map((place) => findPixel(place, from, at)!))).map(brightness);
        expect(Math.max(...seen) / seen.toSorted((a, b) => a - b)[seen.length >> 1]!).toBeLessThan(1.1);
      }
    });
  } finally {
    await browser.close();
  }
});
