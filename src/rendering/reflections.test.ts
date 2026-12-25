import { expect, test } from 'vitest';
import { weaken } from './reflections.ts';

test('reflections get as dark as their room, but an old dark one is never made brighter', () => {
  expect(weaken(4, 1)).toBe(0.25);
  expect(weaken(4, 4)).toBe(1);
  expect(weaken(0.01, 4)).toBe(1);
  expect(weaken(0, 0)).toBe(1);
  expect(weaken(4, 0)).toBe(0);
});
