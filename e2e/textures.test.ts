import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, findPixel, SIZE, spread, type Place } from './places.ts';

test('a texture covers as many metres as the scene file says', async () => {
  const browser = await openHidden();
  const page = await browser.newPage({ viewport: SIZE });
  try {
    await withHome('sunny', (home) => (home['sun'] = { compass: 90, height: 40 }), async (address) => {
      const [from, at]: readonly [Place, Place] = [[2.5, 2.5, 3.8], [2.5, 0, 1.4]];
      const picture = await lookAt(page, address, from, at);
      const places = spread(0.4, 4.6, 200).flatMap((x) => {
        const part = (x % 0.8) / 0.8;
        const pixel = findPixel([x, 0, 1.7], from, at);
        const isNearEdge = [0, 0.25, 1].some((edge) => Math.abs(part - edge) < 0.04);
        return pixel && !isNearEdge ? [{ pixel, isDark: part < 0.25 }] : [];
      });
      const colours = await readPixels(page, picture, places.map(({ pixel }) => pixel));
      const lightOf = (isDark: boolean): readonly number[] => colours.filter((_, index) => places[index]!.isDark === isDark).map(brightness);
      expect(lightOf(true).length).toBeGreaterThan(20);
      expect(Math.max(...lightOf(true))).toBeLessThan(Math.min(...lightOf(false)) - 40);
    });
  } finally {
    await browser.close();
  }
});
