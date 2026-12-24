import { expect, test } from 'vitest';
import { chooseShadeSize } from './contact-shading.ts';

test('a small picture is shaded at half its size', () => {
  expect(chooseShadeSize(1280, 720)).toEqual([640, 360]);
});

test.each([[1920, 1080], [3840, 2160], [6400, 3600], [1206, 2622]])('a picture of %i by %i needs no more shading than a full HD one', (width, height) => {
  const [across, down] = chooseShadeSize(width, height);
  expect(across * down).toBeLessThanOrEqual(960 * 540 * 1.01);
  expect(across / down).toBeCloseTo(width / height, 1);
});

test('a window that is folded away still gets a size that can be drawn', () => {
  expect(chooseShadeSize(1, 1)).toEqual([1, 1]);
});
