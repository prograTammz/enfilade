import { expect, test } from 'vitest';
import { imagesPassed, type ImagesResult } from './pass.ts';

const good: ImagesResult = {
  gpu: { name: 'apple metal-3', software: false },
  repeats: [{ view: 'main', differentShare: 0.001 }],
  controlDifferentShare: 0.9,
};

test('passes at exactly 0.1% different pixels on a real GPU', () => {
  expect(imagesPassed(good)).toBe(true);
});

test('fails when any one view differs too much', () => {
  const repeats = [...good.repeats, { view: 'dark', differentShare: 0.0011 }];
  expect(imagesPassed({ ...good, repeats })).toBe(false);
});

test('fails on a software GPU, however well the pictures match', () => {
  expect(imagesPassed({ ...good, gpu: { name: 'google swiftshader', software: true } })).toBe(false);
});

test('fails when the control pictures look the same, because then the check sees nothing', () => {
  expect(imagesPassed({ ...good, controlDifferentShare: 0 })).toBe(false);
});

test('fails when nothing was compared', () => {
  expect(imagesPassed({ ...good, repeats: [] })).toBe(false);
});
