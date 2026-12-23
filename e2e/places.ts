import type { Pixel } from './pictures.ts';

export type Place = readonly [x: number, y: number, z: number];

export const SIZE = { width: 1280, height: 720 };
const VIEW_ANGLE = 62;

const minus = (a: Place, b: Place): Place => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Place, b: Place): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Place, b: Place): Place => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: Place, by: number): Place => [a[0] * by, a[1] * by, a[2] * by];
const unit = (a: Place): Place => scale(a, 1 / Math.hypot(...a));

export function findPixel(place: Place, from: Place, look: Place): Pixel | null {
  const ahead = unit(minus(look, from));
  const right = unit(cross(ahead, [0, 1, 0]));
  const way = minus(place, from);
  const depth = dot(way, ahead);
  const reach = SIZE.height / 2 / Math.tan((VIEW_ANGLE * Math.PI) / 360);
  const [x, y] = [SIZE.width / 2 + (dot(way, right) / depth) * reach, SIZE.height / 2 - (dot(way, cross(right, ahead)) / depth) * reach];
  return depth > 0.1 && x >= 1 && y >= 1 && x < SIZE.width - 1 && y < SIZE.height - 1 ? [Math.floor(x), Math.floor(y)] : null;
}

export const brightness = ([red, green, blue]: readonly [number, number, number]): number => red + green + blue;

export const spread = (from: number, to: number, count: number): readonly number[] => Array.from({ length: count }, (_, index) => from + ((to - from) * index) / (count - 1));
