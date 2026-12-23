import type { Shape } from './model-shape.ts';

export type Box = readonly [left: number, right: number, low: number, high: number, back: number, front: number];

const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] as const;

export function shapeOfBoxes(boxes: readonly Box[]): Shape {
  const positions = boxes.flatMap(([left, right, low, high, back, front]) => [left, right].flatMap((x) => [low, high].flatMap((y) => [back, front].flatMap((z) => [x, y, z]))));
  const indices = boxes.flatMap((_, box) => FACES.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].map((corner) => box * 8 + corner)));
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
