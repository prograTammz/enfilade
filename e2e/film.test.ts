import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { readPixels } from './pictures.ts';
import { findPixel, SIZE, type Place } from './places.ts';

const strengthOf = (colour: readonly number[]): number => 1 - Math.min(...colour) / Math.max(...colour);

test('paint keeps its colour in full sun, and white stays white', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const [from, at]: readonly Place[] = [[2.5, 1.7, 3.6], [2.5, 0, 1.5]];
    const look = async (colour: string): Promise<number> => {
      let strength = 0;
      await withHome('plain', (home) => Object.assign(home, { items: [], sun: { compass: 0, height: 34 }, materials: [{ id: 'oak', colour, roughness: 0.9, wear: 0 }, { id: 'tiles', colour: '#c9d0d2', roughness: 0.3 }] }), async (address) => {
        const [seen] = await readPixels(page, await lookAt(page, address, from!, at!), [findPixel([2.2, 0, 1.5], from!, at!)!]);
        strength = strengthOf(seen!);
      });
      return strength;
    };
    const [clay, white] = [await look('#b7744f'), await look('#e8e8e8')];
    expect(clay).toBeGreaterThan(0.27);
    expect(white).toBeLessThan(0.08);
  } finally {
    await browser.close();
  }
});
