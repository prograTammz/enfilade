import { expect, test } from 'vitest';
import { summariseFrames } from './frames.ts';

test('reports the longest and median frame', () => {
  expect(summariseFrames([16, 17, 30, 16, 18])).toEqual({
    frames: 5,
    longestMs: 30,
    medianMs: 17,
    overLimit: 0,
  });
});

test('takes the middle of the two central frames when the count is even', () => {
  expect(summariseFrames([10, 40, 20, 30]).medianMs).toBe(25);
});

test('one slow frame shows up even when the median is fine', () => {
  const smoothExceptOnce = [...Array<number>(99).fill(16), 120];
  const summary = summariseFrames(smoothExceptOnce);
  expect(summary.medianMs).toBe(16);
  expect(summary.longestMs).toBe(120);
  expect(summary.overLimit).toBe(1);
});

test('a frame of exactly 1/30 second is within the limit', () => {
  expect(summariseFrames([1000 / 30]).overLimit).toBe(0);
});

test('refuses an empty recording, which would otherwise look like a pass', () => {
  expect(() => summariseFrames([])).toThrow('No frames were recorded');
});

test('leaves the recording in its original order', () => {
  const recording = [30, 10, 20];
  summariseFrames(recording);
  expect(recording).toEqual([30, 10, 20]);
});
