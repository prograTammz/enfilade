import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome } from './homes.ts';
import { readPixels, type Pixel } from './pictures.ts';
import { findPixel, SIZE, type Place } from './places.ts';

export type Colours = readonly (readonly [number, number, number])[];

export async function seePixels(change: (home: any) => void, from: Place, at: Place, pixels: readonly Pixel[], openDoors: readonly string[] = []): Promise<Colours> {
  const browser = await openHidden();
  let colours: Colours = [];
  try {
    const page = await browser.newPage({ viewport: SIZE });
    await withHome('plain', change, async (address) => {
      const picture = await lookAt(page, address, from, at, openDoors);
      colours = await readPixels(page, picture, pixels);
    });
  } finally {
    await browser.close();
  }
  return colours;
}

export const see = (change: (home: any) => void, from: Place, at: Place, places: readonly Place[]): Promise<Colours> => seePixels(change, from, at, places.map((place) => findPixel(place, from, at)!));
