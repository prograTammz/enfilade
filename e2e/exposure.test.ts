import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test('the view outside and the darkest corner can both be read in one picture', async () => {
  const browser = await openHidden();
  const page = await browser.newPage({ viewport: SIZE });
  try {
    await withHome('sunny', () => {}, async (address) => {
      const [from, at]: readonly [Place, Place] = [[4.6, 1.6, 3.6], [0, 1.2, 1.6]];
      const picture = await lookAt(page, address, from, at);
      const outside = spread(1.5, 2.9, 30).flatMap((z) => spread(0.6, 2.2, 30).map((y) => findPixel([0, y, z], from, at)!));
      const window = (await readPixels(page, picture, outside)).map(brightness);
      const average = window.reduce((sum, light) => sum + light, 0) / window.length;
      const variation = Math.sqrt(window.reduce((sum, light) => sum + (light - average) ** 2, 0) / window.length);
      expect(window.filter((light) => light >= 750).length / window.length, 'share of the view that is pure white').toBeLessThan(0.05);
      expect(variation, 'detail in the view outside').toBeGreaterThan(25);
      const corners = [[0, 0.02, 0.05], [0.05, 2.65, 0], [0, 2.65, 3.9]].map((place) => findPixel(place as unknown as Place, from, at)!);
      for (const light of (await readPixels(page, picture, corners)).map(brightness)) expect(light, 'darkest corner').toBeGreaterThan(60);
    });
  } finally {
    await browser.close();
  }
});
