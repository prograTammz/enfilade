import { expect, test } from 'vitest';
import type { Vec3 } from '../home-builder/surface.ts';
import { liftOntoCurve, type Corner } from './lift.ts';

const MIDDLE: Vec3 = [1 / 3, 1 / 3, 1 / 3];

const onBall = (across: number, up: number): Corner => {
  const at: Vec3 = [Math.cos(up) * Math.cos(across), Math.sin(up), Math.cos(up) * Math.sin(across)];
  return { at, facing: at };
};
const ball = [onBall(0, 0), onBall(0.4, 0), onBall(0.2, 0.4)];

test('a point of a flat triangle moves onto the round surface it stands for', () => {
  const far = (point: Vec3): number => Math.abs(Math.hypot(...point) - 1);
  const flat = [0, 1, 2].map((axis) => ball.reduce((sum, { at }) => sum + at[axis]! / 3, 0)) as unknown as Vec3;
  expect(far(flat)).toBeGreaterThan(0.02);
  expect(far(liftOntoCurve(ball, MIDDLE))).toBeLessThan(far(flat) * 0.25);
});

test('a flat surface and a hollow one stay where they are', () => {
  const flat: readonly Corner[] = ([[0, 0, 0], [1, 0, 0], [0, 0, 1]] as const).map((at) => ({ at, facing: [0, 1, 0] }));
  expect(liftOntoCurve(flat, [0.5, 0.25, 0.25])).toEqual([0.25, 0, 0.25]);
  const hollow = ball.map(({ at, facing: [x, y, z] }): Corner => ({ at, facing: [-x, -y, -z] }));
  const middle = [0, 1, 2].map((axis) => ball.reduce((sum, { at }) => sum + at[axis]! / 3, 0));
  liftOntoCurve(hollow, MIDDLE).forEach((part, axis) => expect(part).toBeCloseTo(middle[axis]!, 12));
});
