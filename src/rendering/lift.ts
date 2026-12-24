import type { Vec3 } from '../home-builder/surface.ts';

export interface Corner {
  readonly at: Vec3;
  readonly facing: Vec3;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function liftOntoCurve(corners: readonly Corner[], shares: Vec3): Vec3 {
  const flat = [0, 1, 2].map((axis) => corners.reduce((sum, { at }, index) => sum + at[axis]! * shares[index]!, 0)) as unknown as Vec3;
  const below = corners.map(({ at, facing }) => Math.min(dot([flat[0] - at[0], flat[1] - at[1], flat[2] - at[2]], facing), 0));
  return flat.map((part, axis) => corners.reduce((sum, { facing }, index) => sum - (below[index]! / 2) * facing[axis]! * shares[index]!, part)) as unknown as Vec3;
}
