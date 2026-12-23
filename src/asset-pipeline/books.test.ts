import { describe, expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from '../home-builder/box-shape.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems } from '../home-builder/items.ts';
import { createRandom } from '../home-builder/seeded.ts';
import type { BookPile, Books, Item, Point } from '../scene-contract/home.ts';
import { BOOK_COLOURS, createBooks, fillRow, layPile, type LaidBook, type Row } from './books.ts';
import { drawBooks } from './book-shape.ts';
import { toShape } from './made-shape.ts';
import { openWorkshop } from './make.ts';

const ROWS: Readonly<Record<string, Row>> = {
  wide: { from: -0.5, to: 0.5, height: 0.64, front: 0.24, deep: 0.2, clear: 0.48 },
  low: { from: -0.4, to: 0.4, height: 0.1, front: 0.1, deep: 0.13, clear: 0.2 },
  narrow: { from: -0.1, to: 0.1, height: 1, front: 0.15, deep: 0.24, clear: 0.3 },
};
const SEEDS = Array.from({ length: 60 }, (_, index) => `shelf-${index}`);
const fill = (row: Row, seed: string): readonly LaidBook[] => fillRow(createRandom(seed), row, BOOK_COLOURS);

const faceOf = ({ x, y, thick, high, lean: [cos, sin] }: LaidBook): readonly Point[] =>
  [[0, 0], [thick, 0], [thick, high], [0, high]].map(([across, up]) => [x + cos * across! - sin * up!, y + sin * across! + cos * up!]);

function gapBetween(a: LaidBook, b: LaidBook): number {
  const [first, second] = [faceOf(a), faceOf(b)];
  return Math.max(
    ...[a.lean, b.lean].flatMap(([cos, sin]) => [[cos, sin], [-sin, cos]]).map(([across, up]) => {
      const reach = (face: readonly Point[]) => face.map((corner) => corner[0] * across! + corner[1] * up!);
      return Math.max(Math.min(...reach(first)) - Math.max(...reach(second)), Math.min(...reach(second)) - Math.max(...reach(first)));
    }),
  );
}

describe.each(Object.entries(ROWS))('books on a %s board', (_, row) => {
  test('never overlap, and stay between its ends and under the next board', () => {
    for (const seed of SEEDS) {
      const books = fill(row, seed);
      books.forEach((book, index) => {
        for (const other of books.slice(0, index)) expect(gapBetween(book, other)).toBeGreaterThan(0.0001);
        const corners = faceOf(book);
        const turned = (Math.abs(book.yaw[1]) * book.deep) / 2;
        expect(Math.min(...corners.map(([x]) => x)) - turned).toBeGreaterThanOrEqual(row.from - 1e-9);
        expect(Math.max(...corners.map(([x]) => x)) + turned).toBeLessThanOrEqual(row.to + 1e-9);
        expect(Math.min(...corners.map(([, y]) => y))).toBeGreaterThanOrEqual(row.height - 1e-9);
        expect(Math.max(...corners.map(([, y]) => y))).toBeLessThanOrEqual(row.height + row.clear);
        expect(book.z + (Math.abs(book.yaw[1]) * book.high) / 2).toBeLessThanOrEqual(row.front);
        expect(book.z - book.deep - (Math.abs(book.yaw[1]) * book.high) / 2).toBeGreaterThanOrEqual(row.front - row.deep - 0.04);
      });
    }
  });

  test('leave little room empty', () => {
    const shares = SEEDS.map((seed) => {
      const ends = fill(row, seed).flatMap((book) => faceOf(book).map(([x]) => x));
      return (Math.max(...ends) - row.from) / (row.to - row.from);
    });
    expect(shares.reduce((sum, share) => sum + share, 0) / shares.length).toBeGreaterThan(0.85);
  });
});

test('200 books differ in height, thickness, colour and lean', () => {
  const books = SEEDS.flatMap((seed) => fill(ROWS['wide']!, seed)).slice(0, 200);
  expect(books).toHaveLength(200);
  const spread = (values: readonly number[]): number => Math.max(...values) / Math.min(...values);
  expect(spread(books.map(({ high }) => high))).toBeGreaterThan(1.5);
  expect(spread(books.map(({ thick }) => thick))).toBeGreaterThan(2.5);
  expect(new Set(books.map(({ colour }) => colour)).size).toBeGreaterThan(14);
});

test('most books stand, some lean and a few lie flat', () => {
  const books = SEEDS.flatMap((seed) => fill(ROWS['wide']!, seed));
  const shareOf = (isWanted: (cos: number) => boolean): number => books.filter(({ lean: [cos] }) => isWanted(cos)).length / books.length;
  expect(shareOf((cos) => cos === 1)).toBeGreaterThan(0.7);
  expect(shareOf((cos) => cos > 0 && cos < 1)).toBeGreaterThan(0.05);
  expect(shareOf((cos) => cos === 0)).toBeGreaterThan(0.03);
});

test('a leaning book touches the book it leans on', () => {
  for (const seed of SEEDS) {
    const books = fill(ROWS['wide']!, seed);
    books.forEach((book, index) => {
      if (book.lean[0] < 0.5 || book.lean[0] > 0.999) return;
      expect(Math.min(...books.slice(0, index).map((other) => gapBetween(book, other)))).toBeLessThan(0.0015);
    });
  }
});

test('volumes of a series look alike and count up', () => {
  const next = createBooks(createRandom('series'), 0.3, 0.23, BOOK_COLOURS);
  const books = Array.from({ length: 400 }, next);
  const series = [...Map.groupBy(books.filter(({ volume }) => volume > 0), ({ design }) => design).values()].slice(0, -1);
  expect(series.length).toBeGreaterThan(15);
  for (const volumes of series) {
    expect(volumes.map(({ volume }) => volume)).toEqual(volumes.map((_, index) => index + 1));
    expect(volumes.length).toBeGreaterThan(2);
    expect(new Set(volumes.map(({ high, colour, isHard }) => `${high} ${colour} ${isHard}`)).size).toBe(1);
  }
});

test('titles stay on their spines', () => {
  const books = fill(ROWS['wide']!, 'titles').filter(({ lean }) => lean[0] === 1);
  for (const book of books) {
    const print = drawBooks([book], 'cloth', 'paper')[2]!;
    const [across, up, out] = [0, 1, 2].map((axis) => print.positions.filter((_, index) => index % 3 === axis)) as [number[], number[], number[]];
    if (across.length === 0) continue;
    expect(Math.min(...across)).toBeGreaterThan(book.x);
    expect(Math.max(...across)).toBeLessThan(book.x + book.thick);
    expect(Math.min(...up)).toBeGreaterThan(book.y);
    expect(Math.max(...up)).toBeLessThan(book.y + book.high);
    expect(Math.max(...out)).toBeLessThan(book.z + 0.0003);
  }
});

test('a pile gets smaller towards the top, and nothing sinks in', () => {
  const next = createBooks(createRandom('pile'), 0.3, 0.23, BOOK_COLOURS);
  const pile = layPile(createRandom('pile'), Array.from({ length: 8 }, next), 0, 0.4, 0.1);
  pile.slice(1).forEach((book, index) => {
    expect(book.y).toBeGreaterThan(pile[index]!.y + pile[index]!.thick);
    expect(book.high * book.deep).toBeLessThanOrEqual(pile[index]!.high * pile[index]!.deep);
  });
});

describe('books in a home', () => {
  const SHELF = buildColumns(shapeOfBoxes([...[-0.5, 0.48].map((left): Box => [left, left + 0.02, 0, 1.4, -0.15, 0.15]), ...[0.08, 0.5, 0.9, 1.38].map((low): Box => [-0.48, 0.48, low, low + 0.02, -0.15, 0.15])]));
  const wanted: Books = { kind: 'books', width: 1, depth: 0.2, material: 'cloth', paper: 'paper' };
  const pile: BookPile = { kind: 'book-pile', count: 4, material: 'cloth', paper: 'paper' };
  const furnish = (books: Partial<Item> = {}) => {
    const workshop = openWorkshop(new Map([['shelf', SHELF]]));
    const items: readonly Item[] = [
      { id: 'shelf', model: 'shelf', room: 'room', at: [2, 3], turn: 90 },
      { id: 'novels', make: wanted, room: 'room', at: [2, 3], turn: 90, on: 'shelf', ...books },
      { id: 'pile', make: pile, room: 'room', at: [2, 3], turn: 20, on: 'shelf' },
    ];
    return { placed: new Map(placeItems(items, workshop.shapeOf).map((one) => [one.item.id, one])), made: workshop.made };
  };

  test('fill every covered board, in at most five drawing commands', () => {
    const { placed, made } = furnish();
    const parts = made.get('novels')!;
    expect(parts.length).toBeLessThanOrEqual(5);
    expect(parts.map(({ material }) => material)).toEqual(['cloth', 'paper', 'cloth']);
    const heights = parts[0]!.positions.filter((_, index) => index % 3 === 1);
    for (const board of [0.1, 0.52, 0.92]) expect(heights.some((height) => Math.abs(height - board) < 1e-6)).toBe(true);
    expect(Math.max(...heights)).toBeLessThan(1.38);
    expect(placed.get('novels')!.supported).toBe(1);
  });

  test('a pile stands on top of what is below it', () => {
    const { low, supported, columns } = furnish().placed.get('pile')!;
    expect(low).toBeCloseTo(1.4, 3);
    expect(supported).toBeGreaterThan(0.95);
    expect(columns.top).toBeGreaterThan(0.04);
  });

  test('are the same every time, and different under another name', () => {
    const [first, again, other] = [furnish(), furnish(), furnish({ id: 'novels-2' })];
    expect(again.made.get('novels')).toEqual(first.made.get('novels'));
    expect(other.made.get('novels-2')).not.toEqual(first.made.get('novels'));
  });

  test('every face looks outwards', () => {
    for (const part of furnish().made.get('pile')!) {
      const { positions, indices } = toShape([part]);
      const at = (corner: number) => positions.slice(indices[corner]! * 3, indices[corner]! * 3 + 3);
      for (let first = 0; first < indices.length; first += 3) {
        const [a, b, c] = [at(first), at(first + 1), at(first + 2)];
        const [u, v] = [[0, 1, 2].map((axis) => b[axis]! - a[axis]!), [0, 1, 2].map((axis) => c[axis]! - a[axis]!)] as [number[], number[]];
        const face = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
        const normal = part.normals.slice(indices[first]! * 3, indices[first]! * 3 + 3);
        expect(face[0]! * normal[0]! + face[1]! * normal[1]! + face[2]! * normal[2]!).toBeGreaterThan(0);
      }
    }
  });
});
