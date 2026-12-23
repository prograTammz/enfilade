import { expect, test } from 'vitest';
import { createPacer } from './pace.ts';

const EVERY = 1000 / 120;

function drawnInOneSecond(stepMs: number): number {
  const beat = createPacer(EVERY);
  let drawn = 0;
  for (let now = 0; now < 1000; now += stepMs) if (beat(now).draw) drawn += 1;
  return drawn;
}

test('draws 120 times a second when it is asked often enough', () => {
  expect(drawnInOneSecond(0.25)).toBeGreaterThanOrEqual(119);
  expect(drawnInOneSecond(0.25)).toBeLessThanOrEqual(121);
});

test('keeps the average when the clock only reports whole milliseconds', () => {
  expect(Math.abs(drawnInOneSecond(1) - 120)).toBeLessThanOrEqual(1);
});

test('does not rush to catch up after a long pause', () => {
  const beat = createPacer(EVERY);
  beat(0);
  const late = beat(500);
  expect(late.draw).toBe(true);
  expect(late.waitMs).toBeCloseTo(EVERY);
  expect(beat(501).draw).toBe(false);
});
