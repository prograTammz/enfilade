import { expect, test } from 'vitest';
import { drawWear, WEAR_SIDE } from './wear-picture.ts';

const pixels = drawWear();
const channel = (which: number): readonly number[] => Array.from({ length: WEAR_SIDE * WEAR_SIDE }, (_, index) => (pixels[index * 4 + which]! / 255) * 2 - 1);
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

test('wear brightens as much as it darkens, so the colour of a material stays right on average', () => {
  for (const which of [0, 1, 2, 3]) expect(Math.abs(mean(channel(which)))).toBeLessThan(0.01);
});

test('the picture of wear joins with itself on all sides', () => {
  for (const which of [0, 3]) {
    const values = channel(which);
    const step = (from: number, to: number): number => Math.abs(values[from]! - values[to]!);
    const lines = Array.from({ length: WEAR_SIDE }, (_, line) => line);
    const across = (column: number): number => mean(lines.map((row) => step(row * WEAR_SIDE + column, row * WEAR_SIDE + ((column + 1) % WEAR_SIDE))));
    const down = (row: number): number => mean(lines.map((column) => step(row * WEAR_SIDE + column, ((row + 1) % WEAR_SIDE) * WEAR_SIDE + column)));
    const inside = Math.max(...lines.slice(0, -1).map(across), ...lines.slice(0, -1).map(down));
    expect(across(WEAR_SIDE - 1)).toBeLessThanOrEqual(inside);
    expect(down(WEAR_SIDE - 1)).toBeLessThanOrEqual(inside);
  }
});

test('wear is the same every time', () => expect(drawWear()).toEqual(pixels));
