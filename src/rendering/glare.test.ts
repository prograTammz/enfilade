import { expect, test } from 'vitest';
import { veilAt } from './glare.ts';

test('glare fades with the angle and ends softly', () => {
  const around = [0, 1, 2, 4, 8, 13.9, 14, 30].map((degrees) => veilAt(degrees, 0.01, 1));
  around.slice(1, 7).forEach((veil, index) => expect(veil).toBeLessThan(around[index]!));
  expect(around[5]!).toBeLessThan(around[1]! * 0.001);
  expect(around.slice(6)).toEqual([0, 0]);
  expect(veilAt(3, 0, 1)).toBe(0);
});
