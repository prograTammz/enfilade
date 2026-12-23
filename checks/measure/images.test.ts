import { expect, test } from 'vitest';
import { compareImages, type Image } from './images.ts';

/** Builds a one-row image from grey levels, 0 to 255. */
function greys(...levels: number[]): Image {
  return {
    width: levels.length,
    height: 1,
    data: Uint8ClampedArray.from(levels.flatMap((level) => [level, level, level, 255])),
  };
}

test('identical images have no difference', () => {
  expect(compareImages(greys(0, 128, 255), greys(0, 128, 255))).toEqual({
    differentShare: 0,
    brightnessDifference: 0,
  });
});

test('a channel off by 2 is the same pixel, and off by 3 is a different one', () => {
  expect(compareImages(greys(100, 100), greys(102, 100)).differentShare).toBe(0);
  expect(compareImages(greys(100, 100), greys(103, 100)).differentShare).toBe(0.5);
});

test('a change in one colour channel is enough', () => {
  const red: Image = { width: 1, height: 1, data: Uint8ClampedArray.from([200, 0, 0, 255]) };
  const black: Image = { width: 1, height: 1, data: Uint8ClampedArray.from([0, 0, 0, 255]) };
  expect(compareImages(red, black).differentShare).toBe(1);
});

test('black against white is a full brightness difference', () => {
  expect(compareImages(greys(0, 0), greys(255, 255)).brightnessDifference).toBeCloseTo(1);
});

test('a shadow that moved is not cancelled out by averaging', () => {
  const shadowOnLeft = greys(0, 255);
  const shadowOnRight = greys(255, 0);
  expect(compareImages(shadowOnLeft, shadowOnRight).brightnessDifference).toBeCloseTo(1);
});

test('refuses images of different sizes', () => {
  expect(() => compareImages(greys(0), greys(0, 0))).toThrow('1x1 and 2x1');
});

test('refuses empty images, which would otherwise look identical', () => {
  expect(() => compareImages(greys(), greys())).toThrow('empty');
});
