import type { Flat } from '../home-builder/surface.ts';

type Stroke = readonly Flat[];

interface Letter {
  readonly wide: number;
  readonly strokes: readonly Stroke[];
}

export interface PlacedLetter {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  readonly place: readonly [left: number, bottom: number, right: number, top: number];
}

const DRAWN: Readonly<Record<string, string>> = {
  A: '0,0 2,6 4,0|0.7,2 3.3,2',
  B: '0,0 0,6|~0,6 3.5,6 3.5,3.2 0,3.2|~0,3.2 3.9,3.2 3.9,0 0,0',
  C: '~3.9,4.7 3.4,6 0,6.3 0,-0.3 3.4,0 3.9,1.3',
  D: '0,0 0,6|~0,6 4.3,6 4.3,0 0,0',
  E: '3.3,6 0,6 0,0 3.4,0|0,3.1 2.8,3.1',
  F: '3.3,6 0,6 0,0|0,3 2.7,3',
  G: '~3.9,4.7 3.4,6 0,6.3 0,-0.3 3.6,-0.2 4,1.4|2.4,2.7 4,2.7 4,0.4',
  H: '0,0 0,6|4,0 4,6|0,3.1 4,3.1',
  I: '0,0 0,6',
  J: '~2.4,6 2.4,2 2.4,-0.1 0.1,-0.2 0,1.2',
  K: '0,0 0,6|3.7,6 0,2.4|1.3,3.6 3.9,0',
  L: '0,6 0,0 3.1,0',
  M: '0,0 0,6 2.4,1.5 4.8,6 4.8,0',
  N: '0,0 0,6 4,0 4,6',
  O: '~2.2,6 0,6 0,0 4.4,0 4.4,6 2.2,6',
  P: '0,0 0,6|~0,6 3.7,6 3.7,2.8 0,2.8',
  Q: '~2.2,6 0,6 0,0 4.4,0 4.4,6 2.2,6|2.8,1.4 4.5,-0.4',
  R: '0,0 0,6|~0,6 3.7,6 3.7,2.8 0,2.8|1.8,2.8 3.9,0',
  S: '~3.5,4.9 3.1,6 0.1,6.2 0.1,3.6 1.8,3.1 3.7,2.6 3.7,-0.2 0.5,0 0,1.2',
  T: '0,6 4,6|2,6 2,0',
  U: '~0,6 0,2 0,-0.1 4,-0.1 4,2 4,6',
  V: '0,6 2,0 4,6',
  W: '0,6 1.4,0 2.8,5 4.2,0 5.6,6',
  X: '0,0 4,6|0,6 4,0',
  Y: '0,6 2,3 4,6|2,3 2,0',
  Z: '0,6 3.9,6 0,0 4,0',
  '.': '0,0 0,0.1',
};

const [ACROSS, DOWN, CELL] = [8, 4, 64];
const TALL = 6;
const SCALE = 40 / TALL;
const MARGIN = 12;
const HALF_STROKE = 0.4;
const APART = 1.7;
const SPACE = 2.6;
const ROUNDINGS = 2;

export const LETTERS_SIZE = [ACROSS * CELL, DOWN * CELL] as const;

function round(stroke: Stroke): Stroke {
  const cut = (a: Flat, b: Flat, share: number): Flat => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
  return [stroke[0]!, ...stroke.slice(1).flatMap((point, index) => [cut(stroke[index]!, point, 0.25), cut(stroke[index]!, point, 0.75)]), stroke.at(-1)!];
}

function read(drawn: string): Letter {
  const strokes = drawn.split('|').map((line) => {
    const isRound = line.startsWith('~');
    const points = line.replace('~', '').split(' ').map((point) => point.split(',').map(Number) as [number, number]);
    return isRound ? Array.from({ length: ROUNDINGS }).reduce<Stroke>(round, points) : points;
  });
  return { strokes, wide: Math.max(...strokes.flat().map(([x]) => x)) };
}

const NAMES = Object.keys(DRAWN);
const ALPHABET: ReadonlyMap<string, Letter> = new Map(NAMES.map((name) => [name, read(DRAWN[name]!)]));

function distanceTo([x, y]: Flat, [ax, ay]: Flat, [bx, by]: Flat): number {
  const [alongX, alongY] = [bx - ax, by - ay];
  const share = Math.min(Math.max(((x - ax) * alongX + (y - ay) * alongY) / (alongX * alongX + alongY * alongY || 1), 0), 1);
  const [offX, offY] = [x - ax - alongX * share, y - ay - alongY * share];
  return Math.sqrt(offX * offX + offY * offY);
}

export function drawLetters(): Uint8Array<ArrayBuffer> {
  const [wide, high] = LETTERS_SIZE;
  const pixels = new Uint8Array(wide * high);
  NAMES.forEach((name, index) => {
    const [left, bottom] = [(index % ACROSS) * CELL, Math.floor(index / ACROSS) * CELL];
    const texelOf = (units: number, way: 1 | -1): number => Math.min(Math.max(Math.floor((units + way * (HALF_STROKE + 1 / SCALE)) * SCALE + MARGIN), 0), CELL - 1);
    for (const stroke of ALPHABET.get(name)!.strokes) {
      stroke.slice(1).forEach((to, step) => {
        const from = stroke[step]!;
        for (let row = texelOf(Math.min(from[1], to[1]), -1); row <= texelOf(Math.max(from[1], to[1]), 1); row += 1) {
          for (let column = texelOf(Math.min(from[0], to[0]), -1); column <= texelOf(Math.max(from[0], to[0]), 1); column += 1) {
            const distance = distanceTo([(column + 0.5 - MARGIN) / SCALE, (row + 0.5 - MARGIN) / SCALE], from, to);
            const texel = (bottom + row) * wide + left + column;
            pixels[texel] = Math.max(pixels[texel]!, Math.round(Math.min(Math.max((HALF_STROKE - distance) * SCALE + 0.5, 0), 1) * 255));
          }
        }
      });
    }
  });
  return pixels;
}

const advanceOf = (letter: string): number => (letter === ' ' ? SPACE : ALPHABET.get(letter)!.wide + APART);

export const measureText = (text: string): number => (Array.from(text).reduce((sum, letter) => sum + advanceOf(letter), 0) - APART) / TALL;

export function writeText(text: string): readonly PlacedLetter[] {
  const edge = MARGIN / SCALE / 2;
  let at = 0;
  return Array.from(text).flatMap((name) => {
    const start = at;
    at += advanceOf(name);
    if (name === ' ') return [];
    const index = NAMES.indexOf(name);
    const { wide } = ALPHABET.get(name)!;
    const [left, bottom] = [(index % ACROSS) * CELL + MARGIN, Math.floor(index / ACROSS) * CELL + MARGIN];
    const [low, high] = [-edge, TALL + edge];
    return [{
      from: (start - edge) / TALL,
      to: (start + wide + edge) / TALL,
      low: low / TALL,
      high: high / TALL,
      place: [(left - edge * SCALE) / LETTERS_SIZE[0], (bottom - edge * SCALE) / LETTERS_SIZE[1], (left + (wide + edge) * SCALE) / LETTERS_SIZE[0], (bottom + high * SCALE) / LETTERS_SIZE[1]],
    }];
  });
}
