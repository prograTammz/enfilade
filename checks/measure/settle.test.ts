import { expect, test } from 'vitest';
import type { Image } from './images.ts';
import { measureSettling } from './settle.ts';

/** One row of grey pixels. The first two never change, so only the last two should count. */
function picture(a: number, b: number): Image {
  return { width: 4, height: 1, data: Uint8ClampedArray.from([50, 50, a, b].flatMap((v) => [v, v, v, 255])) };
}

const before = picture(0, 0);

test('settles at the first picture that stays close to the final one', () => {
  const samples = [
    { atMs: 0, picture: picture(0, 0) },
    { atMs: 50, picture: picture(100, 100) },
    { atMs: 100, picture: picture(199, 199) },
    { atMs: 150, picture: picture(200, 200) },
  ];
  expect(measureSettling(before, samples)).toEqual({ settledMs: 100, changedShare: 0.5 });
});

test('a picture that drifts away again has not settled yet', () => {
  const samples = [
    { atMs: 0, picture: picture(200, 200) },
    { atMs: 50, picture: picture(100, 100) },
    { atMs: 100, picture: picture(200, 200) },
    { atMs: 150, picture: picture(200, 200) },
  ];
  expect(measureSettling(before, samples).settledMs).toBe(100);
});

test('only changed pixels count, so a small leftover shadow is not averaged away', () => {
  // 10 out of 255 is 3.9% over the two changed pixels, but under 2% over all four.
  const samples = [
    { atMs: 0, picture: picture(190, 190) },
    { atMs: 50, picture: picture(200, 200) },
    { atMs: 100, picture: picture(200, 200) },
  ];
  expect(measureSettling(before, samples).settledMs).toBe(50);
});

test('reports null when the picture was still changing at the end', () => {
  const samples = [
    { atMs: 0, picture: picture(0, 0) },
    { atMs: 50, picture: picture(100, 100) },
    { atMs: 100, picture: picture(200, 200) },
  ];
  expect(measureSettling(before, samples).settledMs).toBeNull();
});

test('refuses a move that changed nothing, which would otherwise look instant', () => {
  const samples = [{ atMs: 0, picture: before }, { atMs: 50, picture: before }];
  expect(() => measureSettling(before, samples)).toThrow('changed nothing');
});
