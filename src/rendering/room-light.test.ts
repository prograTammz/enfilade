import { describe, expect, test } from 'vitest';
import { findMissing, type Share } from './room-light.ts';

const sunny = (share: number): Share => ({ average: [3, 2, 1], share });

describe('the even light in a room', () => {
  test('makes up for the daylight that closed doors keep out', () => {
    expect(findMissing([sunny(0)], [0.5, 0.5, 0.5])).toEqual([6, 4, 2]);
    expect(findMissing([sunny(0.75), { average: [1, 1, 1], share: 0 }], [1, 1, 1])).toEqual([1.75, 1.5, 1.25]);
  });

  test('is not there when every door is open, or when no daylight ever comes in', () => {
    expect(findMissing([sunny(1)], [0.5, 0.5, 0.5])).toEqual([0, 0, 0]);
    expect(findMissing([], [0.5, 0.5, 0.5])).toEqual([0, 0, 0]);
    expect(findMissing([sunny(0)], [0, 0, 0])).toEqual([0, 0, 0]);
  });
});
