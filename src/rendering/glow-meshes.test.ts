import { expect, test } from 'vitest';
import type { Glow } from './glow.ts';
import { darkenNear } from './glow-meshes.ts';
import type { LightShape } from './light-patches.ts';

test('the fitting right beside a bulb passes on none of its light, and everything else does', () => {
  const triangleAt = (x: number): readonly number[] => [x, 1, 0, x + 0.01, 1, 0, x, 1.01, 0];
  const shape: LightShape = { positions: Float32Array.from([0.05, 0.3, 2].flatMap(triangleAt)), normals: new Float32Array(27), colours: new Float32Array(9).fill(0.5), isTwoSided: false };
  const glow = { at: [0, 1, 0] } as unknown as Glow;
  expect([...darkenNear([shape], [glow])[0]!.colours]).toEqual([0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  expect([...darkenNear([shape], [])[0]!.colours]).toEqual(new Array(9).fill(0.5));
});
