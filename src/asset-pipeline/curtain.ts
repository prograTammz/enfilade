import type { Joint } from '../home-builder/joints.ts';
import { createNoise, createRandom, ease } from '../home-builder/seeded.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Curtain } from '../scene-contract/home.ts';
import { lengthOf } from '../scene-contract/length.ts';
import { buildBox, buildSheet, type MadePart } from './made-shape.ts';

export const CURTAIN_DEPTH = 0.12;

const HANGING = { narrowest: 0.05, widest: 0.1, shallowest: 0.018, deepest: 0.036 };
const GATHERED = { narrowest: 0.028, widest: 0.05, shallowest: 0.03, deepest: 0.042 };
const FLATTEST = 0.3;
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

function layFolds(width: number, seed: string, { narrowest, widest, shallowest, deepest }: typeof HANGING): readonly Fold[] {
  const random = createRandom(seed);
  const widths: number[] = [];
  for (let laid = 0; laid < width; laid += widths.at(-1)!) widths.push(narrowest + (widest - narrowest) * random());
  const scale = width / widths.reduce((sum, one) => sum + one, 0);
  let x = -width / 2;
  return [0, ...widths].map((wide, index) => {
    x += wide * scale;
    return { x, out: (index % 2 === 0 ? 1 : -1) * (shallowest + (deepest - shallowest) * random()) };
  });
}

function flattenFolds(edge: readonly Vec3[], wider: number): number {
  const lengthAt = (across: number, deep: number): number => edge.slice(1).reduce((sum, [x, , z], index) => sum + lengthOf((x - edge[index]![0]) * across, (z - edge[index]![2]) * deep), 0);
  const cloth = lengthAt(1, 1);
  let [low, high] = [FLATTEST, 1];
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (lengthAt(wider, middle) > cloth) high = middle;
    else low = middle;
  }
  return low;
}

export function makeCurtain({ width, height, material, rail, closes }: Curtain, seed: string): readonly MadePart[] {
  const folds = layFolds(width, seed, closes ? GATHERED : HANGING);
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
  const edge = Array.from({ length: columns }, (_, column) => pointAt(column, ROWS - 1));
  const lengths = [0];
  for (const [index, [x, , z]] of edge.slice(1).entries()) lengths.push(lengths.at(-1)! + lengthOf(x - edge[index]![0], z - edge[index]![2]));
  const cloth = buildSheet(material, columns, ROWS, pointAt, (column, row) => [lengths[column]!, top * (1 - row / (ROWS - 1))]);
  const stays = closes?.stays === 'right' ? width / 2 : -width / 2;
  const goes = closes ? stays - Math.sign(stays) * closes.to : width / 2;
  const [left, right] = [Math.min(stays, goes), Math.max(stays, goes)];
  const joint: Joint | null = closes ? { id: seed, low: [-width / 2, ABOVE_FLOOR, CLOTH_AT - FARTHEST_OUT], high: [width / 2, top, CLOTH_AT + FARTHEST_OUT], stretch: { at: [stays, 0, CLOTH_AT], by: [closes.to / width, 1, flattenFolds(edge, closes.to / width)] } } : null;
  const brackets = Math.max(Math.ceil((right - left) / FARTHEST_BRACKETS), 1) + 1;
  const wall = -CURTAIN_DEPTH / 2;
  const held = Array.from({ length: brackets }, (_, index) => left + 0.06 + ((right - left - 0.12) * index) / (brackets - 1));
  return [
    { ...cloth, look: 'sheer', ...(joint ? { joint } : {}) },
    buildBox(rail, [left, top, CLOTH_AT - TRACK.width / 2], [right, height, CLOTH_AT + TRACK.width / 2]),
    ...held.map((x) => buildBox(rail, [x - BRACKET / 2, top + 0.004, wall], [x + BRACKET / 2, height - 0.004, CLOTH_AT])),
    { ...buildBox(material, [-width / 2, ABOVE_FLOOR, CLOTH_AT - FARTHEST_OUT], [width / 2, top, CURTAIN_DEPTH / 2]), look: 'hidden' },
  ];
}
