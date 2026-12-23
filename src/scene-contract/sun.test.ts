import { expect, test } from 'vitest';
import { towardsSun } from './sun.ts';

test('the compass points the way the scene file says', () => {
  const round = (compass: number, height: number): readonly number[] => towardsSun({ compass, height }).map((part) => Math.round(part * 100) / 100 + 0);
  expect(round(0, 0)).toEqual([0, 0, -1]);
  expect(round(90, 0)).toEqual([1, 0, 0]);
  expect(round(180, 0)).toEqual([0, 0, 1]);
  expect(round(270, 30)).toEqual([-0.87, 0.5, 0]);
});
