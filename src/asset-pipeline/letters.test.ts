import { describe, expect, test } from 'vitest';
import { createRandom } from '../home-builder/seeded.ts';
import { drawLetters, LETTERS_SIZE, measureText, writeText } from './letters.ts';
import { inventAuthor, inventTitle } from './titles.ts';

const CELL = 64;

describe('letters', () => {
  test('keep clear of the edges of their place in the picture', () => {
    const pixels = drawLetters();
    const [wide, high] = LETTERS_SIZE;
    expect(pixels).toHaveLength(wide * high);
    pixels.forEach((value, index) => {
      const [column, row] = [index % wide % CELL, Math.floor(index / wide) % CELL];
      if (Math.min(column, row, CELL - 1 - column, CELL - 1 - row) < 6) expect(value).toBe(0);
    });
    expect(pixels.includes(255)).toBe(true);
  });

  test('follow each other without touching, and end where the measure says', () => {
    const line = writeText('THE COPPER KITCHEN');
    expect(line).toHaveLength(16);
    line.slice(1).forEach(({ from }, index) => expect(from).toBeGreaterThanOrEqual(line[index]!.from));
    const edge = line[0]!.from;
    expect(edge).toBeLessThan(0);
    expect(line.at(-1)!.to).toBeCloseTo(measureText('THE COPPER KITCHEN') - edge, 5);
  });

  test('can write every title and author', () => {
    const random = createRandom('library');
    const texts = Array.from({ length: 600 }, (_, index) => (index % 2 ? inventAuthor(random) : inventTitle(random)));
    for (const text of texts) expect(measureText(text)).toBeGreaterThan(0);
    expect(new Set(texts.filter((_, index) => index % 2 === 0)).size).toBeGreaterThan(200);
  });
});
