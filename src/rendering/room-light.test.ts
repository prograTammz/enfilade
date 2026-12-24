import { describe, expect, test } from 'vitest';
import { addLight, findMissing, type Share } from './room-light.ts';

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

test('the eye counts only light that is there: no daylight behind a closed door, and lamps in their own colour', () => {
  const [daylight, lamp] = [[3, 2, 1], [0.1, 0.1, 0.1]] as const;
  expect(addLight([[daylight, [0, 0, 0]], [lamp, [5, 4, 2]]])).toEqual([0.5, 0.4, 0.2]);
  expect(addLight([[daylight, [1, 1, 1]], [lamp, [0, 0, 0]]])).toEqual([3, 2, 1]);
});

test('even light that makes up for lost daylight counts as much as the daylight did', () => {
  const [daylight, even] = [[3, 2, 1], [0.5, 0.5, 0.5]] as const;
  expect(addLight([[daylight, [0.25, 0.25, 0.25]], [even, findMissing([sunny(0.25)], even)]])).toEqual([3, 2, 1]);
});
