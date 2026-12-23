import { createNoise, createRandom, ease } from '../home-builder/seeded.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Curtain } from '../scene-contract/home.ts';
import { buildBox, buildSheet, type MadePart } from './made-shape.ts';

export const CURTAIN_DEPTH = 0.12;

const NARROWEST_FOLD = 0.05;
const WIDEST_FOLD = 0.1;
const SHALLOWEST = 0.018;
const DEEPEST = 0.036;
const FARTHEST_OUT = 0.044;
const CLOTH_AT = 0.012;
const PER_FOLD = 7;
const ROWS = 30;
const STEEP = 1.25;
const TRACK = { width: 0.024, height: 0.018 };
const BRACKET = 0.02;
const FARTHEST_BRACKETS = 1.2;
const ABOVE_FLOOR = 0.008;

interface Fold {
  readonly x: number;
  readonly out: number;
}

function layFolds(width: number, seed: string): readonly Fold[] {
  const random = createRandom(seed);
  const widths: number[] = [];
  for (let laid = 0; laid < width; laid += widths.at(-1)!) widths.push(NARROWEST_FOLD + (WIDEST_FOLD - NARROWEST_FOLD) * random());
  const scale = width / widths.reduce((sum, one) => sum + one, 0);
  let x = -width / 2;
  return [0, ...widths].map((wide, index) => {
    x += wide * scale;
    return { x, out: (index % 2 === 0 ? 1 : -1) * (SHALLOWEST + (DEEPEST - SHALLOWEST) * random()) };
  });
}

export function makeCurtain({ width, height, material, rail }: Curtain, seed: string): readonly MadePart[] {
  const folds = layFolds(width, seed);
  const noise = createNoise(seed);
  const top = height - TRACK.height;
  const columns = (folds.length - 1) * PER_FOLD + 1;
  const pointAt = (column: number, row: number): Vec3 => {
    const down = row / (ROWS - 1);
    const from = Math.min(Math.floor(column / PER_FOLD), folds.length - 2);
    const share = column / PER_FOLD - from;
    const [fold, next] = [folds[from]!, folds[from + 1]!];
    const outAt = (index: number, out: number): number => out * (0.5 + 0.5 * ease(Math.min(down / 0.35, 1))) * (1 + 0.35 * noise(index * 7.3, down * 2.1));
    const sway = (index: number): number => 0.02 * down * noise(index * 5.1 + 30, down * 1.7);
    const [start, end] = [fold.x + sway(from), next.x + sway(from + 1)];
    const x = start + (end - start) * (share + STEEP * (share - ease(share)));
    const out = outAt(from, fold.out) + (outAt(from + 1, next.out) - outAt(from, fold.out)) * ease(share);
    const y = top - (top - ABOVE_FLOOR) * down + (row === ROWS - 1 ? 0.003 * noise(column * 0.2, 9) : 0);
    return [Math.min(Math.max(x, -width / 2), width / 2), y, CLOTH_AT + Math.min(Math.max(out, -FARTHEST_OUT), FARTHEST_OUT)];
  };
  const lengths = [0];
  for (let column = 1; column < columns; column += 1) {
    const [a, b] = [pointAt(column - 1, ROWS - 1), pointAt(column, ROWS - 1)];
    lengths.push(lengths.at(-1)! + Math.sqrt((a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2));
  }
  const cloth = buildSheet(material, columns, ROWS, pointAt, (column, row) => [lengths[column]!, top * (1 - row / (ROWS - 1))]);
  const brackets = Math.max(Math.ceil(width / FARTHEST_BRACKETS), 1) + 1;
  const wall = -CURTAIN_DEPTH / 2;
  const held = Array.from({ length: brackets }, (_, index) => -width / 2 + 0.06 + ((width - 0.12) * index) / (brackets - 1));
  return [
    { ...cloth, look: 'sheer' },
    buildBox(rail, [-width / 2, top, CLOTH_AT - TRACK.width / 2], [width / 2, height, CLOTH_AT + TRACK.width / 2]),
    ...held.map((x) => buildBox(rail, [x - BRACKET / 2, top + 0.004, wall], [x + BRACKET / 2, height - 0.004, CLOTH_AT])),
    { ...buildBox(material, [-width / 2, ABOVE_FLOOR, CLOTH_AT - FARTHEST_OUT], [width / 2, top, CURTAIN_DEPTH / 2]), look: 'hidden' },
  ];
}
