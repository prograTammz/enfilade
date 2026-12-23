import type { Point } from './home.ts';

const RADIANS = 0.017453292519943295;

export function wayOf(turn: number): Point {
  const quarters = Math.round(turn / 90);
  const rest = (turn - quarters * 90) * RADIANS;
  const square = rest * rest;
  const sin = rest * (1 - (square / 6) * (1 - (square / 20) * (1 - (square / 42) * (1 - (square / 72) * (1 - square / 110)))));
  const cos = 1 - (square / 2) * (1 - (square / 12) * (1 - (square / 30) * (1 - (square / 56) * (1 - square / 90))));
  const ways: readonly Point[] = [[cos, sin], [-sin, cos], [-cos, -sin], [sin, -cos]];
  return ways[((quarters % 4) + 4) % 4]!;
}
