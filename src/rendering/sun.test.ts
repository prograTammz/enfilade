import { expect, test } from 'vitest';
import { findLampColour } from './lamp-colour.ts';
import { sunColour } from './sun.ts';

const besideRed = ([red, green, blue]: readonly [number, number, number]): readonly [number, number] => [green / red, blue / red];

test.each([5, 10.5, 20, 40, 60])('sunlight at %d degrees is as green as glowing things with as much blue, not greener', (height) => {
  const [green, blue] = besideRed(sunColour(height));
  const glow = Array.from({ length: 80 }, (_, step) => besideRed(findLampColour(2000 + step * 60) as [number, number, number])).toSorted((a, b) => Math.abs(a[1] - blue) - Math.abs(b[1] - blue))[0]!;
  expect(Math.abs(green - glow[0])).toBeLessThan(0.12);
});

test('the lower the sun, the warmer its light', () => {
  const blues = [60, 40, 20, 10, 5].map((height) => besideRed(sunColour(height))[1]);
  expect(blues).toEqual(blues.toSorted((a, b) => b - a));
});
