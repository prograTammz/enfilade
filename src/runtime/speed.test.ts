import { expect, test } from 'vitest';
import { summarizeSpeed } from './speed.ts';

test('counts pictures, late ones and the longest wait', () => {
  const gaps = [...Array.from({ length: 118 }, () => 8), 16, 40];
  expect(summarizeSpeed(gaps, [1, 3])).toEqual({ pictures: 120, perSecond: 120, longestMs: 40, late: 2, workMs: 2, longestWorkMs: 3 });
});

test('says nothing was drawn when nothing was', () => {
  expect(summarizeSpeed([], [])).toEqual({ pictures: 0, perSecond: 0, longestMs: 0, late: 0, workMs: 0, longestWorkMs: 0 });
});
