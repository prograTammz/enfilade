import { describe, expect, test } from 'vitest';
import type { LightLayout, LightPlace } from '../home-builder/light-layout.ts';
import { fillBuried, smoothLight } from './smooth.ts';

const SIZE = 64;
const place = (x: number): LightPlace => ({ x, y: 0, width: 30, height: 64, texelsPerMetre: 40, from: [0, 0] });
const LAYOUT: LightLayout = { size: SIZE, texelsPerMetre: 40, places: new Map([['left', place(0)], ['right', place(30)]]) };

function paint(light: (x: number, y: number) => number): Float32Array {
  return Float32Array.from({ length: SIZE * SIZE * 3 }, (_, index) => light(Math.floor(index / 3) % SIZE, Math.floor(index / 3 / SIZE)));
}

const at = (colours: Float32Array, x: number, y: number): number => colours[(y * SIZE + x) * 3]!;

describe('smoothing baked light', () => {
  test('takes away most of the noise and keeps the brightness', () => {
    let state = 3;
    const noisy = paint((x) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return x < 60 ? 1 + (state / 2147483648 - 0.5) * 0.1 : 0;
    });
    const spread = (colours: Float32Array): number => {
      const lights = Array.from({ length: 20 * 50 }, (_, index) => at(colours, 5 + (index % 20), 5 + Math.floor(index / 20)));
      const average = lights.reduce((sum, light) => sum + light, 0) / lights.length;
      expect(average).toBeCloseTo(1, 2);
      return Math.sqrt(lights.reduce((sum, light) => sum + (light - average) ** 2, 0) / lights.length);
    };
    expect(spread(smoothLight(noisy, LAYOUT))).toBeLessThan(spread(noisy) / 3);
  });

  test('keeps the edge of a shadow sharp', () => {
    const smooth = smoothLight(paint((_, y) => (y < 32 ? 1 : 0.4)), LAYOUT);
    expect(at(smooth, 10, 31)).toBeCloseTo(1, 2);
    expect(at(smooth, 10, 32)).toBeCloseTo(0.4, 2);
  });

  test('never mixes one surface with its neighbour in the light map, or with empty places', () => {
    const smooth = smoothLight(paint((x) => (x < 30 ? 1 : x < 60 ? 1.05 : 0)), LAYOUT);
    expect(at(smooth, 29, 20)).toBeCloseTo(1, 6);
    expect(at(smooth, 30, 20)).toBeCloseTo(1.05, 6);
    expect(at(smooth, 59, 20)).toBeCloseTo(1.05, 6);
    expect(at(smooth, 62, 20)).toBe(0);
  });
});

describe('light behind things that touch the wall', () => {
  test('is taken from the wall beside them, so no dark line shows along their edge', () => {
    const filled = fillBuried(paint((x, y) => (x < 30 ? (y < 20 ? 0 : 0.8) : x < 60 ? 0.3 : 0)), LAYOUT);
    expect([at(filled, 10, 17), at(filled, 10, 18), at(filled, 10, 19), at(filled, 10, 20)].map((light) => Number(light.toFixed(4)))).toEqual([0, 0.8, 0.8, 0.8]);
    expect(at(filled, 29, 10)).toBe(0);
  });

  test('stays dark in a dark room, and a real shadow keeps its light', () => {
    expect(Math.max(...fillBuried(paint(() => 0), LAYOUT))).toBe(0);
    const shaded = paint((_, y) => (y < 32 ? 1 : 0.05));
    expect(fillBuried(shaded, LAYOUT)).toEqual(shaded);
  });
});
