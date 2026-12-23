import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../home-builder/surface.ts';
import { countOpenEdges, findCoarsestCurve, volumeOf } from './mesh-checks.ts';
import { bend, buildFrame, buildRoundBox, buildSlab, buildTube, roundOutline, standUp, type Outline } from './rounded.ts';

const ROUND: Outline = { width: 0.4, depth: 0.4, front: [0.2, 0.2], back: [0.2, 0.2] };
const PIPE: readonly Vec3[] = [[0, 0, 0], ...bend([0, 0, 0], [0, 0.5, 0], [0, 0.5, 0.4], 0.1), [0, 0.5, 0.4]];

const SHAPES = {
  'a round slab': { part: buildSlab('steel', ROUND, 0, 0.1, 0.01), volume: Math.PI * 0.04 * 0.1 },
  'a rounded box': { part: buildRoundBox('steel', [-0.3, 0.1, -0.2], [0.3, 0.6, 0.2], 0.004), volume: 0.6 * 0.5 * 0.4 },
  'a frame': { part: buildFrame('steel', { width: 0.6, depth: 0.9, front: [0.01, 0.01], back: [0.01, 0.01] }, 0, 0.03, 0.04, 0.003), volume: 0.03 * (0.6 * 0.9 - 0.52 * 0.82) },
  'a frame that was stood up': { part: standUp(buildFrame('steel', { width: 0.6, depth: 0.9, front: [0.01, 0.01], back: [0.01, 0.01] }, 0, 0.03, 0.04, 0.003), 0.45), volume: 0.03 * (0.6 * 0.9 - 0.52 * 0.82) },
  'a bent pipe': { part: buildTube('steel', PIPE, 0.02, [1, 0, 0]), volume: Math.PI * 0.0004 * (0.7 + (Math.PI / 2) * 0.1) },
};

describe.each(Object.entries(SHAPES))('%s', (_, { part, volume }) => {
  test('is closed, faces outwards and holds as much as it should', () => {
    expect(countOpenEdges([part])).toBe(0);
    expect(volumeOf(part) / volume).toBeGreaterThan(0.97);
    expect(volumeOf(part) / volume).toBeLessThan(1.01);
  });

  test('has a whole normal and a place on its texture at every corner', () => {
    const corners = part.positions.length / 3;
    expect([part.normals.length / 3, part.places.length / 2]).toEqual([corners, corners]);
    for (let corner = 0; corner < corners; corner += 1) expect(Math.hypot(...part.normals.slice(corner * 3, corner * 3 + 3))).toBeCloseTo(1, 6);
  });
});

test('an outline fills its width and depth, with its own corners at the front and at the back', () => {
  const outline = roundOutline({ width: 0.4, depth: 0.6, front: [0.2, 0.3], back: [0.01, 0.01], at: [1, 2] });
  const [across, along] = [0, 1].map((axis) => outline.map((point) => point[axis]!)) as [number[], number[]];
  expect([Math.min(...across), Math.max(...across), Math.min(...along), Math.max(...along)].map((metres) => Number(metres.toFixed(6)))).toEqual([0.8, 1.2, 1.7, 2.3]);
  const widthAt = (far: number): number => Math.max(...outline.filter(([, z]) => Math.abs(z - far) < 0.011).map(([x]) => x)) - 1;
  expect(widthAt(1.7)).toBeCloseTo(0.2, 6);
  expect(widthAt(2.3)).toBeLessThan(0.07);
});

test('a coarse curve is measured by how far it is from the true one', () => {
  const pipe = (sides: number) => buildTube('steel', [[0, 0, 0], [0, 1, 0]], 0.1, [1, 0, 0], sides);
  for (const sides of [8, 16, 32]) expect(findCoarsestCurve(pipe(sides)) / (0.1 * (1 - Math.cos(Math.PI / sides)))).toBeCloseTo(1, 1);
});
