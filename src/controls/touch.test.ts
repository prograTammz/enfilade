import { expect, test } from 'vitest';
import { joinIntents, STILL } from './intent.ts';
import { createTouchControls, STICK_REACH } from './touch.ts';

const WIDTH = 390;
const FRAME = 1 / 60;

test('one thumb walks while the other looks', () => {
  const controls = createTouchControls();
  controls.touch(1, [80, 600], WIDTH);
  controls.touch(2, [300, 600], WIDTH);
  controls.move(1, [80, 600 - STICK_REACH]);
  controls.move(2, [340, 590]);
  const intent = controls.read(FRAME);
  expect(intent.forward).toBeCloseTo(1);
  expect(intent.right).toBeCloseTo(0);
  expect(intent.turn).toBeGreaterThan(0.1);
  expect(intent.tilt).toBeLessThan(0);
});

test('a small push walks slowly, and a resting thumb stands still', () => {
  const controls = createTouchControls();
  controls.touch(1, [80, 600], WIDTH);
  controls.move(1, [83, 597]);
  expect(controls.read(FRAME)).toMatchObject({ forward: 0, right: 0 });
  controls.move(1, [80, 600 - STICK_REACH / 2]);
  const { forward } = controls.read(FRAME);
  expect(forward).toBeGreaterThan(0.2);
  expect(forward).toBeLessThan(0.6);
});

test('the stick follows a thumb that slides away, so turning back is quick', () => {
  const controls = createTouchControls();
  controls.touch(1, [80, 600], WIDTH);
  controls.move(1, [80, 400]);
  expect(controls.read(FRAME).forward).toBeCloseTo(1);
  controls.move(1, [80, 400 + STICK_REACH * 2]);
  expect(controls.read(FRAME).forward).toBeCloseTo(-1);
});

test('lifting one thumb leaves the other working', () => {
  const controls = createTouchControls();
  controls.touch(1, [80, 600], WIDTH);
  controls.touch(2, [300, 600], WIDTH);
  controls.move(1, [80, 500]);
  controls.lift(2);
  expect(controls.read(FRAME).forward).toBeCloseTo(1);
  controls.lift(1);
  expect(controls.stick).toBeNull();
  expect(controls.read(FRAME)).toMatchObject({ forward: 0, right: 0 });
});

test('a flick glides to a stop, and a thumb that rests before lifting does not', () => {
  const glide = (rest: number): number => {
    const controls = createTouchControls();
    controls.touch(2, [350, 600], WIDTH);
    for (let step = 1; step <= 6; step += 1) {
      controls.move(2, [350 - step * 10, 600]);
      controls.read(FRAME);
    }
    for (let step = 0; step < rest; step += 1) controls.read(FRAME);
    controls.lift(2);
    const turns = Array.from({ length: 90 }, () => controls.read(FRAME).turn);
    expect(turns.at(-1)).toBeCloseTo(0, 10);
    return turns.reduce((sum, turn) => sum + turn, 0);
  };
  expect(glide(0)).toBeLessThan(-0.1);
  expect(Math.abs(glide(20))).toBeLessThan(0.005);
});

test('a glide turns equally far at 60 and 120 pictures a second', () => {
  const glide = (rate: number): number => {
    const controls = createTouchControls();
    controls.touch(2, [350, 600], WIDTH);
    for (let step = 1; step <= rate / 5; step += 1) {
      controls.move(2, [350 - (step * 600) / rate, 600]);
      controls.read(1 / rate);
    }
    controls.lift(2);
    return Array.from({ length: rate * 2 }, () => controls.read(1 / rate).turn).reduce((sum, turn) => sum + turn, 0);
  };
  expect(Math.abs(glide(60) / glide(120) - 1)).toBeLessThan(0.03);
});

test('keys and touch together are no faster than one of them', () => {
  const joined = joinIntents({ ...STILL, forward: 1, turn: 0.1 }, { ...STILL, forward: 1, right: 1, turn: 0.2 });
  expect(Math.hypot(joined.forward, joined.right)).toBeCloseTo(1);
  expect(joined.turn).toBeCloseTo(0.3);
});
