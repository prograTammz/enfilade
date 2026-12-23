import { expect, test } from 'vitest';
import { createNoise, createRandom } from './seeded.ts';

test('the same name gives the same numbers, spread evenly between 0 and 1', () => {
  const [first, again, other] = ['rug', 'rug', 'rag'].map((seed) => Array.from({ length: 4000 }, createRandom(seed)));
  expect(again).toEqual(first);
  expect(other).not.toEqual(first);
  const tenths = Array.from({ length: 10 }, (_, tenth) => first!.filter((value) => Math.floor(value * 10) === tenth).length);
  expect(Math.min(...tenths)).toBeGreaterThan(330);
  expect(Math.max(...tenths)).toBeLessThan(470);
});

test('noise changes smoothly and uses its whole range', () => {
  const noise = createNoise('rug');
  const values = Array.from({ length: 5000 }, (_, step) => noise(step * 0.01, 3.7));
  const steps = values.slice(1).map((value, index) => Math.abs(value - values[index]!));
  expect(Math.max(...steps)).toBeLessThan(0.04);
  expect(Math.max(...values)).toBeGreaterThan(0.6);
  expect(Math.min(...values)).toBeLessThan(-0.6);
});
