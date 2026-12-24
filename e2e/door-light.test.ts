import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome, lookAt, withHome } from './homes.ts';
import { readPixels } from './pictures.ts';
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
