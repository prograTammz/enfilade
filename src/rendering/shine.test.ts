import { describe, expect, test } from 'vitest';
import type { PlacedLamp, Shade } from '../home-builder/lamps.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { findShine } from './shine.ts';

const AT: Vec3 = [0, 2, 0];
const lampWith = (own: Partial<PlacedLamp['lamp']>, shades: readonly Shade[] = []): PlacedLamp => ({ lamp: { id: 'lamp', lumens: 1000, kelvin: 3000, ...own }, room: 'room', at: AT, radius: 0.03, shades });
const cloth = (): readonly [number, number, number] => [0.8, 0.7, 0.5];

function tube(radius: number, low: number, high: number): Shade {
  const around = 24;
  const positions = Array.from({ length: around * 2 }, (_, index) => {
    const turn = (Math.floor(index / 2) / around) * 2 * Math.PI;
    return [Math.cos(turn) * radius, index % 2 ? high : low, Math.sin(turn) * radius];
  }).flat();
  const indices = Array.from({ length: around }, (_, step) => {
    const [a, b, c, d] = [step * 2, step * 2 + 1, ((step + 1) % around) * 2, ((step + 1) % around) * 2 + 1];
    return [a, b, c, c, b, d];
  }).flat();
  return { material: 'linen', positions: Float32Array.from(positions), normals: new Float32Array(positions.length), indices };
}

describe('the light of a lamp at the eye', () => {
  test('a bare bulb shines the same all round, and weaker further away', () => {
    const shine = findShine(lampWith({}), cloth);
    expect(shine([2, 2, 0])[1]).toBeCloseTo(1 / (16 * Math.PI), 6);
    expect(shine([0, 0, 2])[1]).toBeCloseTo(1 / (4 * Math.PI * 8), 6);
  });

  test('a spot shines into the eye only from inside its beam', () => {
    const shine = findShine(lampWith({ beam: 40 }), cloth);
    expect(shine([0.2, 0, 0])[1]).toBeGreaterThan(shine([1.2, 0, 0])[1] * 3);
    expect(shine([3, 1.8, 0])[1]).toBe(0);
    expect(shine([0, 3, 0])[1]).toBe(0);
  });

  test('a shade hides the bulb from the side and takes on the colour of its cloth, but not from below', () => {
    const [shaded, bare] = [findShine(lampWith({}, [tube(0.2, 1.88, 2.12)]), cloth), findShine(lampWith({}), cloth)];
    const beside: Vec3 = [3, 2, 0];
    expect(shaded(beside)[1]).toBeLessThan(bare(beside)[1] * 0.6);
    expect(shaded(beside)[1]).toBeGreaterThan(bare(beside)[1] * 0.05);
    expect(shaded(beside)[2] / shaded(beside)[0]).toBeCloseTo(0.5 / 0.8, 2);
    expect(shaded([0.3, 0.5, 0])[1]).toBeGreaterThan(bare([0.3, 0.5, 0])[1] * 0.9);
  });
});
