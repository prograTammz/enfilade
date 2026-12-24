import { createRandom, ease, type Random } from '../home-builder/seeded.ts';

export const WEAR_SIDE = 256;

const CHANNELS = 4;
const FINE = [32, 64, 128];
const BROAD = [3, 5, 11];
const FAINTER = 0.55;
const STEEPNESS = 6;

function drawNoise(random: Random, cells: number): readonly number[] {
  const knots = Array.from({ length: cells * cells }, () => random() * 2 - 1);
  const knot = (column: number, row: number): number => knots[(row % cells) * cells + (column % cells)]!;
  return Array.from({ length: WEAR_SIDE * WEAR_SIDE }, (_, index) => {
    const [x, y] = [((index % WEAR_SIDE) / WEAR_SIDE) * cells, (Math.floor(index / WEAR_SIDE) / WEAR_SIDE) * cells];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [right, down] = [ease(x - column), ease(y - row)];
    const top = knot(column, row) * (1 - right) + knot(column + 1, row) * right;
    const bottom = knot(column, row + 1) * (1 - right) + knot(column + 1, row + 1) * right;
    return top * (1 - down) + bottom * down;
  });
}

function pileUp(random: Random, sizes: readonly number[]): readonly number[] {
  const layers = sizes.map((cells) => drawNoise(random, cells));
  const sum = layers[0]!.map((_, index) => layers.reduce((total, layer, depth) => total + layer[index]! * FAINTER ** depth, 0));
  const middle = sum.reduce((total, value) => total + value, 0) / sum.length;
  const most = sum.reduce((largest, value) => Math.max(largest, Math.abs(value - middle)), 0);
  return sum.map((value) => (value - middle) / most);
}

export function drawWear(): Uint8Array<ArrayBuffer> {
  const random = createRandom('wear');
  const [fine, broad] = [pileUp(random, FINE), pileUp(random, BROAD)];
  const at = (x: number, y: number): number => fine[((y + WEAR_SIDE) % WEAR_SIDE) * WEAR_SIDE + ((x + WEAR_SIDE) % WEAR_SIDE)]!;
  const encode = (value: number): number => Math.round((Math.min(Math.max(value, -1), 1) * 0.5 + 0.5) * 255);
  const pixels = new Uint8Array(WEAR_SIDE * WEAR_SIDE * CHANNELS);
  fine.forEach((value, index) => {
    const [x, y] = [index % WEAR_SIDE, Math.floor(index / WEAR_SIDE)];
    const [across, along] = [at(x - 1, y) - at(x + 1, y), at(x, y - 1) - at(x, y + 1)];
    pixels.set([value, (across * STEEPNESS) / 2, (along * STEEPNESS) / 2, broad[index]!].map(encode), index * CHANNELS);
  });
  return pixels;
}
