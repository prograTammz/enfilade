import { expect, test } from '@playwright/test';
import { brightness, type Place } from './places.ts';
import { see } from './see.ts';

const RED = { id: 'trim', colour: '#d01010', roughness: 0.6 };
const isRed = ([red, green]: readonly number[]): boolean => red! > green! * 2;

test('walls meet the floor in a skirting board, unless the home file says no', async () => {
  const [from, at, places]: readonly [Place, Place, readonly Place[]] = [[2.5, 1.4, 1], [2.5, 0.6, 4], [[2, 0.04, 3.985], [3, 0.04, 3.985], [2, 0.2, 4]]];
  expect((await see((home) => (home.materials.push(RED), (home.items = [])), from, at, places)).map(isRed)).toEqual([true, true, false]);
  expect((await see((home) => (home.materials.push(RED), (home.rooms[0].skirting = null), (home.items = [])), from, at, places)).map(isRed)).toEqual([false, false, false]);
});

test('the bar in the middle of a window casts its shadow on the floor', async () => {
  const lit = (change: (home: any) => void): Promise<readonly number[]> =>
    see((home) => (Object.assign(home, { items: [], sun: { compass: 0, height: 34 } }), change(home)), [4.8, 2.4, 0.3], [1.6, 0.6, 3.2], [[2.1, 0, 1.8], [2.5, 0, 1.8], [2.9, 0, 1.8]]).then((colours) => colours.map(brightness));
  const [left, bar, right] = await lit(() => {});
  expect(Math.min(left!, right!) - bar!).toBeGreaterThan(60);
  const open = await lit((home) => (home.openings[0].frame = null));
  expect(Math.max(...open) - Math.min(...open)).toBeLessThan(60);
});
