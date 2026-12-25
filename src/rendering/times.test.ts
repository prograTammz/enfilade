import { expect, test } from 'vitest';
import type { Daytime } from '../scene-contract/lamps.ts';
import { chooseSun } from './sun.ts';
import { createClock } from './times.ts';

const [WEST, EAST] = [{ compass: 255, height: 10 }, { compass: 95, height: 20 }];
const timeWith = (id: string, sun: Daytime['sun']): Daytime => ({ id, sun, sky: null, on: new Set() });
const TIMES = [timeWith('morning', EAST), timeWith('evening', WEST), timeWith('night', null)];
const sharesOf = ({ hours }: ReturnType<typeof createClock>): readonly number[] => hours.map(({ share }) => share);
const sum = (shares: readonly number[]): number => shares.reduce((total, share) => total + share, 0);

test('one time fades into another, and together they are always one whole', () => {
  const clock = createClock(TIMES, 'evening');
  expect(clock.pass(1)).toBe(false);
  clock.turnTo('night');
  const seen = Array.from({ length: 200 }, () => {
    clock.pass(0.01);
    return sharesOf(clock);
  });
  for (const shares of seen) expect(sum(shares)).toBeCloseTo(1);
  const nights = seen.map(([, , night]) => night!);
  expect(nights).toEqual(nights.toSorted((a, b) => a - b));
  expect(Math.max(...nights.map((share, index) => share - (nights[index - 1] ?? 0)))).toBeLessThan(0.02);
  expect(sharesOf(clock)).toEqual([0, 0, 1]);
  expect(clock.pass(0.01)).toBe(false);
});

test('turning back halfway goes on from there without a jump', () => {
  const clock = createClock(TIMES, 'evening');
  clock.turnTo('night');
  clock.pass(0.7);
  const halfway = sharesOf(clock);
  clock.turnTo('morning');
  clock.pass(0.001);
  sharesOf(clock).forEach((share, index) => expect(share).toBeCloseTo(halfway[index]!, 3));
  clock.pass(Infinity);
  expect(sharesOf(clock)).toEqual([1, 0, 0]);
});

test('the sun moves only while it gives no light', () => {
  const clock = createClock(TIMES, 'evening');
  clock.turnTo('morning');
  const seen = Array.from({ length: 200 }, () => {
    clock.pass(0.01);
    return chooseSun(clock.hours)!;
  });
  const moved = seen.findIndex(({ sun }) => sun === EAST);
  expect(seen[0]!.sun).toBe(WEST);
  expect(seen[moved - 1]!.share).toBeLessThan(0.02);
  expect(seen[moved]!.share).toBeLessThan(0.02);
  expect(seen.at(-1)).toEqual({ sun: EAST, share: 1 });
});
