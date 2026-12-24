import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { bakeInto, copyHome, lookAt, withoutTrim } from './homes.ts';
import { readPixels, type Pixel } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 64;

test('the light of a lamp fades down a thin curtain without hard edges', async () => {
  const browser = await openHidden();
  try {
    await copyHome('sunny', withoutTrim((home: any) => {
      home.materials.push({ id: 'voile', colour: '#e8e4dc', roughness: 0.9 }, { id: 'steel', colour: '#808080', roughness: 0.4 });
      home.openings = home.openings.filter(({ kind }: { kind: string }) => kind === 'door');
      Object.assign(home, {
        sun: undefined,
        sky: undefined,
        times: [{ id: 'night' }],
        items: [{ id: 'curtain', make: { kind: 'curtain', width: 1.2, height: 2.5, material: 'voile', rail: 'steel' }, room: 'room', at: [2.5, 0.06], turn: 0, height: 0 }],
        lamps: [{ id: 'lamp', room: 'room', at: [3.3, 0.6], height: 1.5, lumens: 800, kelvin: 2700 }],
      });
    }), async (folder) => {
      await bakeInto(folder, RAYS);
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        const [from, at]: readonly [Place, Place] = [[2.5, 1.4, 2.6], [2.5, 1.4, 0]];
        const picture = await lookAt(page, served.address, from, at);
        const [top, low] = [findPixel([2.5, 2.2, 0.06], from, at)![1], findPixel([2.5, 0.5, 0.06], from, at)![1]];
        const columns = spread(1.95, 3.05, 90).map((x) => findPixel([x, 1.4, 0.06], from, at)![0]);
        const rows = Array.from({ length: low - top }, (_, row) => top + row);
        const lights = (await readPixels(page, picture, columns.flatMap((x) => rows.map((y): Pixel => [x, y])))).map(brightness);
        const steps = lights.flatMap((light, index) => (index % rows.length < rows.length - 3 ? [Math.abs(light - lights[index + 3]!)] : []));
        const sorted = steps.toSorted((a, b) => a - b);
        expect(lights.reduce((sum, light) => sum + light, 0) / lights.length).toBeGreaterThan(150);
        expect(sorted[Math.floor(sorted.length * 0.995)]!, 'steps down the cloth').toBeLessThan(10);
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
});
