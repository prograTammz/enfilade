import type { PlacedItem } from '../home-builder/items.ts';
import { createRandom, type Random } from '../home-builder/seeded.ts';
import { findBoards } from '../home-builder/shelf.ts';
import type { BookPile, Books, Item } from '../scene-contract/home.ts';
import { drawBooks } from './book-shape.ts';
import type { MadePart } from './made-shape.ts';

export interface Book {
  readonly thick: number;
  readonly high: number;
  readonly deep: number;
  readonly isHard: boolean;
  readonly colour: string;
  readonly design: string;
  readonly volume: number;
}

export interface LaidBook extends Book {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly lean: readonly [cos: number, sin: number];
  readonly yaw: readonly [cos: number, sin: number];
}

export interface Row {
  readonly from: number;
  readonly to: number;
  readonly height: number;
  readonly front: number;
  readonly deep: number;
  readonly clear: number;
}

interface Format {
  readonly high: readonly [number, number];
  readonly thick: readonly [number, number];
  readonly shape: number;
  readonly hard: number;
}

const FORMATS: readonly Format[] = [
  { high: [0.168, 0.182], thick: [0.012, 0.032], shape: 0.62, hard: 0 },
  { high: [0.195, 0.212], thick: [0.012, 0.036], shape: 0.65, hard: 0.25 },
  { high: [0.215, 0.24], thick: [0.018, 0.045], shape: 0.66, hard: 0.8 },
  { high: [0.215, 0.24], thick: [0.018, 0.045], shape: 0.66, hard: 0.8 },
  { high: [0.255, 0.3], thick: [0.014, 0.04], shape: 0.76, hard: 0.9 },
];

export const BOOK_COLOURS = ['#6e2a26', '#8c3b2e', '#b5583a', '#c9973f', '#d8c08a', '#e7dcc3', '#efe9dc', '#56663f', '#2f4a3a', '#3f6f6a', '#27405e', '#4d6f92', '#8fa6b2', '#4b3a55', '#2b2a2c', '#4a4038', '#7a6a58', '#a39a8c'];

const UPRIGHT = [1, 0] as const;
const FLAT = [0, 1] as const;
const HEADROOM = 0.015;
const LOOSE = 0.0012;
const SETBACK = [0.004, 0.018] as const;
const SAME_SERIES = 0.16;
const GENTLE = 0.1;
const STEEP = 0.3;
const APART = 0.0003;

const between = (random: Random, [least, most]: readonly [number, number]): number => least + (most - least) * random();
const pick = <T>(random: Random, choices: readonly T[]): T => choices[Math.floor(random() * choices.length)]!;
const wayOfSlope = (slope: number): readonly [number, number] => {
  const cos = 1 / Math.sqrt(1 + slope * slope);
  return [cos, slope * cos];
};

export function createBooks(random: Random, highest: number, deepest: number, colours: readonly string[]): () => Book {
  const formats = FORMATS.filter(({ high }) => high[0] <= highest);
  const fitting = formats.length > 0 ? formats : [{ ...FORMATS[0]!, high: [highest * 0.92, highest] as const }];
  let series: Book | null = null;
  let left = 0;
  return () => {
    if (series && left > 0) {
      left -= 1;
      series = { ...series, volume: series.volume + 1 };
      return { ...series, thick: series.thick * between(random, [0.85, 1.15]) };
    }
    const format = pick(random, fitting);
    const high = Math.min(between(random, format.high), highest);
    const book = { high, thick: between(random, format.thick), deep: Math.min(high * format.shape * between(random, [0.96, 1.04]), deepest), isHard: random() < format.hard, colour: pick(random, colours), design: `${Math.floor(random() * 1e9)}`, volume: 0 };
    if (random() >= SAME_SERIES) return book;
    [series, left] = [{ ...book, volume: 1 }, 2 + Math.floor(random() * 5)];
    return series;
  };
}

export function layPile(random: Random, books: readonly Book[], x: number, y: number, front: number): readonly LaidBook[] {
  let low = y;
  return books.toSorted((a, b) => b.high * b.deep - a.high * a.deep).map((book) => {
    const yaw = wayOfSlope(between(random, [-0.09, 0.09]));
    const laid = { ...book, x: x + book.high / 2 + between(random, [-0.006, 0.006]), y: low, z: front - between(random, SETBACK), lean: FLAT, yaw };
    low += book.thick + APART;
    return laid;
  });
}

export function fillRow(random: Random, { from, to, height, front, deep, clear }: Row, colours: readonly string[]): readonly LaidBook[] {
  const next = createBooks(random, clear - HEADROOM, deep - SETBACK[1], colours);
  const laid: LaidBook[] = [];
  const standing: { readonly right: number; readonly high: number }[] = [];
  const setBack = (): number => front - between(random, SETBACK);
  let x = from;

  const standUp = (count: number): boolean => {
    for (let index = 0; index < count; index += 1) {
      const book = next();
      if (x + book.thick > to) return false;
      laid.push({ ...book, x, y: height, z: setBack(), lean: UPRIGHT, yaw: UPRIGHT });
      standing.push({ right: x + book.thick, high: book.high });
      x += book.thick + APART + LOOSE * random();
    }
    return true;
  };

  const leanOver = (count: number): void => {
    if (laid.at(-1)?.lean !== UPRIGHT) return;
    const slope = between(random, [GENTLE, STEEP]);
    const lean = wayOfSlope(slope);
    let foot = x;
    for (let index = 0; index < count; index += 1) {
      const book = next();
      const start = Math.max(foot, ...standing.map(({ right, high }) => right + APART + Math.min(high, book.high * lean[0]) * slope));
      const end = start + book.thick * lean[0];
      if (end > to || book.high * lean[0] + book.thick * lean[1] > clear) return;
      laid.push({ ...book, x: start, y: height, z: setBack(), lean, yaw: UPRIGHT });
      foot = start + book.thick / lean[0] + APART;
      x = end + between(random, [0.003, 0.02]);
    }
  };

  const layFlat = (count: number): void => {
    const books = Array.from({ length: count }, next);
    const long = Math.max(...books.map(({ high, deep: far }) => high + far * 0.1)) + 0.014;
    if (x + long > to || books.reduce((sum, { thick }) => sum + thick + APART, 0) > clear) return;
    laid.push(...layPile(random, books, x + long / 2, height, front - 0.012));
    x += long + between(random, [0.002, 0.012]);
  };

  while (standUp(3 + Math.floor(random() * 8))) {
    const choice = random();
    if (choice < 0.5) leanOver(1 + Math.floor(random() * 3));
    else if (choice < 0.72) layFlat(2 + Math.floor(random() * 4));
  }
  leanOver(2);
  return laid;
}

export function makeBooks({ width, depth, material, paper, colours = BOOK_COLOURS }: Books, { id, at, turn, height }: Item, onto: PlacedItem): readonly MadePart[] {
  const boards = findBoards(onto, { at, turn, width, depth, height });
  const laid = boards.flatMap((board, index) => fillRow(createRandom(`${id} ${index}`), board, colours));
  return drawBooks(laid, material, paper);
}

export function makeBookPile({ count, material, paper, colours = BOOK_COLOURS }: BookPile, id: string): readonly MadePart[] {
  const random = createRandom(id);
  const next = createBooks(random, 0.3, 0.23, colours);
  const books = Array.from({ length: count }, next);
  const front = Math.max(...books.map(({ deep }) => deep)) / 2 + SETBACK[1];
  return drawBooks(layPile(random, books, 0, 0, front), material, paper);
}
