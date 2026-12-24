import { expect, test } from 'vitest';
import { createStill, SHIFTS, type Scene, type Step } from './still.ts';

const HERE: Scene = { view: { position: [1, 1.6, 2], yaw: 0.3, pitch: -0.1 }, doorTurns: [0, 0], gain: [2, 2, 2] };
const walkTo = (x: number): Scene => ({ ...HERE, view: { ...HERE.view, position: [x, 1.6, 2] } });
const kinds = (steps: readonly Step[]): readonly string[] => steps.map(({ kind }) => kind);
const repeat = (count: number, next: () => Step): readonly Step[] => Array.from({ length: count }, next);

function stopHere(): ReturnType<typeof createStill> {
  const still = createStill();
  repeat(1 + SHIFTS.length, () => still.next(HERE));
  return still;
}

test('a picture is fully smooth within 0.3 seconds, even at 60 pictures a second', () => {
  expect((SHIFTS.length + 1) / 60).toBeLessThan(0.3);
});

test('the shifted pictures lie around the unshifted one, so nothing seems to move', () => {
  const sums = SHIFTS.map((_, last) => SHIFTS.slice(0, last + 1).reduce(([x, y], [across, down]) => [x + across, y + down], [0, 0]).map((sum) => Math.abs(sum) / (last + 1)));
  expect(Math.max(...sums.flat())).toBeLessThan(0.25);
  expect(Math.max(...sums.at(-1)!)).toBeLessThan(1e-9);
  expect(Math.max(...SHIFTS.flat().map(Math.abs))).toBeLessThanOrEqual(0.5);
  expect(new Set(SHIFTS.map(String)).size).toBe(SHIFTS.length);
});

test('walking draws plain pictures', () => {
  const still = createStill();
  expect(kinds([1, 1.01, 1.02].map((x) => still.next(walkTo(x))))).toEqual(['move', 'move', 'move']);
});

test('stopping sharpens the picture, and then nothing more is drawn', () => {
  const still = createStill();
  still.next(HERE);
  const steps = repeat(SHIFTS.length + 100, () => still.next(HERE));
  expect(kinds(steps.slice(0, SHIFTS.length))).toEqual(SHIFTS.map(() => 'sharpen'));
  expect(new Set(kinds(steps.slice(SHIFTS.length)))).toEqual(new Set(['rest']));
});

test('every shifted picture counts the same', () => {
  const still = createStill();
  still.next(HERE);
  const shares = repeat(SHIFTS.length, () => still.next(HERE)).map((step) => (step.kind === 'sharpen' ? step.share : NaN));
  const weights = shares.map((share, index) => shares.slice(index + 1).reduce((left, later) => left * (1 - later), share));
  weights.forEach((weight) => expect(weight).toBeCloseTo(1 / SHIFTS.length, 9));
});

test.each<[string, Scene]>([
  ['a step', walkTo(1.001)],
  ['a look aside', { ...HERE, view: { ...HERE.view, yaw: 0.301 } }],
  ['a door that swings', { ...HERE, doorTurns: [0, 0.01] }],
])('%s is drawn at once, and sharpened again afterwards', (_, changed) => {
  const still = stopHere();
  expect(still.next(HERE).kind).toBe('rest');
  expect(kinds([still.next(changed), still.next(changed)])).toEqual(['move', 'sharpen']);
});

test('a drift too small to see in one picture is still noticed when it adds up', () => {
  const still = stopHere();
  const steps = Array.from({ length: 40 }, (_, index) => still.next(walkTo(1 + index * 1e-6)));
  expect(kinds(steps)).toContain('move');
});

test('while the eye still adjusts, the finished picture only gets brighter or darker', () => {
  const still = stopHere();
  expect(still.next({ ...HERE, gain: [2.2, 2.2, 2.2] }).kind).toBe('brighten');
  expect(still.next({ ...HERE, gain: [2.2, 2.2, 2.2] }).kind).toBe('rest');
  expect(still.next({ ...HERE, gain: [2.201, 2.2, 2.2] }).kind).toBe('rest');
});

test('a new window size starts over', () => {
  const still = stopHere();
  still.restart();
  expect(kinds([still.next(HERE), still.next(HERE)])).toEqual(['move', 'sharpen']);
});
