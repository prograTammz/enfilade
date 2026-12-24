import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { copyHome, lookAt, withoutTrim } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';
import type { Colours } from './see.ts';

const INSIDE: Place = [3, 1.1, 2];

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const strengthOf = (colours: Colours, channel: 0 | 1 | 2): number => mean(colours.map((colour) => colour[channel] - Math.min(...colour)));

async function seeAgainstTheSun(item: object, at: Place, places: readonly Place[]): Promise<Colours> {
  const browser = await openHidden();
  try {
    return await copyHome('sunny', withoutTrim((home: any) => {
      home.items = [item];
      home.materials.push({ id: 'voile', colour: '#d06a50', roughness: 0.9 }, { id: 'steel', colour: '#808080', roughness: 0.4 });
    }), async (folder) => {
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        return await readPixels(page, await lookAt(page, served.address, INSIDE, at), places.map((place) => findPixel(place, INSIDE, at)!));
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
}

test('a curtain with the sun behind it keeps its colour and shows its folds', async () => {
  const at: Place = [0, 1.3, 2.2];
  const places = spread(1.9, 2.5, 60).flatMap((z) => spread(1.1, 1.5, 5).map((y): Place => [0.1, y, z]));
  const curtain = { id: 'curtain', make: { kind: 'curtain', width: 1.6, height: 2.5, material: 'voile', rail: 'steel' }, room: 'room', at: [0.06, 2.2], turn: -90, height: 0 };
  const seen = await seeAgainstTheSun(curtain, at, places);
  const lights = seen.map(brightness).toSorted((a, b) => a - b);
  expect(strengthOf(seen, 0)).toBeGreaterThan(45);
  expect(lights[270]! - lights[30]!).toBeGreaterThan(90);
});
