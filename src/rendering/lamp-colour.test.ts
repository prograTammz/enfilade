import { expect, test } from 'vitest';
import { brightnessOf } from './eye.ts';
import { findLampColour } from './lamp-colour.ts';

test('a lamp of 6500 kelvin is close to white, and one of 2700 is orange', () => {
  for (const part of findLampColour(6500)) expect(Math.abs(part - 1)).toBeLessThan(0.06);
  const [red, green, blue] = findLampColour(2700);
  expect(red / green).toBeGreaterThan(1.8);
  expect(green / blue).toBeGreaterThan(2.5);
});

test('lamps get steadily bluer with more kelvin, and never brighter', () => {
  const colours = Array.from({ length: 106 }, (_, step) => findLampColour(1500 + step * 100));
  for (const colour of colours) expect(brightnessOf(colour)).toBeCloseTo(1, 6);
  const cold = colours.map(([red, , blue]) => blue / red);
  for (let step = 1; step < cold.length; step += 1) expect(cold[step]!).toBeGreaterThanOrEqual(cold[step - 1]! - 1e-9);
  expect(cold.at(-1)!).toBeGreaterThan(1.5);
});
