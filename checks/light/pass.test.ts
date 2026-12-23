import { expect, test } from 'vitest';
import { movePassed } from './pass.ts';

test('passes at exactly 2 seconds and exactly 33.3 ms', () => {
  expect(movePassed({ settledMs: 2000, longestFrameMs: 1000 / 30 })).toBe(true);
});

test('fails when it settles too late, or never does', () => {
  expect(movePassed({ settledMs: 2001, longestFrameMs: 10 })).toBe(false);
  expect(movePassed({ settledMs: null, longestFrameMs: 10 })).toBe(false);
});

test('fails on a single long frame, however fast it settles', () => {
  expect(movePassed({ settledMs: 0, longestFrameMs: 34 })).toBe(false);
});
