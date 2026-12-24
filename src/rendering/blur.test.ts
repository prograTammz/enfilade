import { expect, test } from 'vitest';
import { LEVELS, spreadRays } from './blur.ts';

const spreadOf = (level: number): number => {
  const rays = spreadRays(level);
  return rays.reduce((sum, [across, back, towards]) => sum + Math.hypot(across, back) * towards, 0) / rays.reduce((sum, [, , towards]) => sum + towards, 0);
};

test('rougher levels spread their rays wider', () => {
  const spreads = Array.from({ length: LEVELS - 1 }, (_, index) => spreadOf(index + 1));
  expect(spreads).toEqual(spreads.toSorted((a, b) => a - b));
  expect(spreads[0]).toBeLessThan(0.15);
  expect(spreads.at(-1)).toBeGreaterThan(0.5);
});

test.each(Array.from({ length: LEVELS - 1 }, (_, index) => index + 1))('the rays of level %i are directions around the middle', (level) => {
  const rays = spreadRays(level);
  for (const [across, back, towards, blur] of rays) {
    expect(Math.hypot(across, back, towards)).toBeCloseTo(1, 5);
    expect(towards).toBeGreaterThan(0);
    expect(blur).toBeGreaterThanOrEqual(0);
  }
  for (const side of [0, 1] as const) expect(Math.abs(rays.reduce((sum, ray) => sum + ray[side], 0) / rays.length)).toBeLessThan(0.05);
});
