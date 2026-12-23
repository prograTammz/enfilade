import type { Random } from '../home-builder/seeded.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { LaidBook } from './books.ts';
import type { MadePart } from './made-shape.ts';

const BOARD = { hard: 0.0024, soft: 0.0005 };
const INSET = 0.003;
const LIP = 0.0012;
const ROUNDEST = 0.0045;
const LETTERS = 0.0065;
const INKS = ['#c8a45a', '#ece2cc', '#23201d'];
const PALE = 0.35;
const FADED = 0.75;

type Rgb = Vec3;

interface Stripe {
  readonly to: number;
  readonly sides: Rgb;
  readonly middle: Rgb;
}

const toLine = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toRgb = (hex: string): Rgb => [1, 3, 5].map((start) => toLine(parseInt(hex.slice(start, start + 2), 16) / 255)) as [number, number, number];
const brightness = ([red, green, blue]: Rgb): number => red * 0.21 + green * 0.72 + blue * 0.07;
const mix = (a: Rgb, b: Rgb, share: number): Rgb => a.map((part, index) => part + (b[index]! - part) * share) as [number, number, number];

class Pile {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly places: number[] = [];
  readonly colours: number[] = [];
  readonly indices: number[] = [];

  addFace(corners: readonly Vec3[], normals: readonly Vec3[], places: readonly (readonly [number, number])[], colour: Rgb): void {
    const first = this.positions.length / 3;
    corners.forEach((corner, index) => {
      this.positions.push(...corner);
      this.normals.push(...normals[index]!);
      this.places.push(...places[index]!);
      this.colours.push(...colour);
    });
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
}

function writeTitle(random: Random, from: number, to: number, base: Rgb, ink: Rgb): readonly Stripe[] {
  const stripes: Stripe[] = [];
  let at = from;
  while (at < to - 0.02) {
    const end = Math.min(at + 0.022 + 0.07 * random(), to);
    stripes.push({ to: end, sides: base, middle: ink }, { to: Math.min(end + 0.014, to), sides: base, middle: base });
    at = end + 0.014;
  }
  return [...stripes, { to, sides: base, middle: base }];
}

function paintSpine(random: Random, base: Rgb): readonly Stripe[] {
  const dark = brightness(base) < PALE;
  const own = toRgb(dark ? INKS[random() < 0.55 ? 0 : 1]! : INKS[2]!);
  const ink = mix(base, own, FADED);
  const plain = (to: number): Stripe => ({ to, sides: base, middle: base });
  const band = (to: number): Stripe => ({ to, sides: own, middle: own });
  const style = random();
  if (style < 0.3) return [plain(0.12), ...writeTitle(random, 0.12, 0.22, base, ink), plain(0.4), ...writeTitle(random, 0.4, 0.9, base, ink), plain(1)];
  if (style < 0.6) return [plain(0.05), band(0.057), plain(0.1), ...writeTitle(random, 0.1, 0.2, base, ink), plain(0.5), ...writeTitle(random, 0.5, 0.88, base, ink), plain(0.94), band(0.947), plain(1)];
  if (style < 0.8) {
    const label = mix(base, toRgb(dark ? INKS[1]! : INKS[2]!), 0.85);
    const labelInk = mix(label, base, 0.8);
    return [plain(0.58), band(0.586), { to: 0.62, sides: label, middle: label }, ...writeTitle(random, 0.62, 0.82, label, labelInk), { to: 0.86, sides: label, middle: label }, band(0.866), plain(1)];
  }
  const other = mix(base, dark ? [0.8, 0.76, 0.66] : [0.05, 0.05, 0.06], 0.55);
  return [{ to: 0.28, sides: other, middle: other }, plain(0.36), ...writeTitle(random, 0.36, 0.92, base, ink), plain(1)];
}

function drawBook(book: LaidBook, cover: Pile, pages: Pile, random: Random): void {
  const { thick, high, deep, isHard, x, y, z, lean: [cos, sin], yaw: [turnCos, turnSin] } = book;
  const [board, inset] = isHard ? [BOARD.hard, INSET] : [BOARD.soft, 0];
  const bulge = isHard ? Math.min(thick * 0.16, ROUNDEST) : Math.min(thick * 0.04, 0.001);
  const hinge = -(LIP + bulge);
  const [centreX, centreZ] = [x + (cos * thick - sin * high) / 2, z - deep / 2];
  const spin = (across: number, up: number, out: number): Vec3 => {
    const [flatX, flatZ] = [cos * across - sin * up, out];
    return [turnCos * flatX - turnSin * flatZ, sin * across + cos * up, turnSin * flatX + turnCos * flatZ];
  };
  const place = (across: number, up: number, out: number): Vec3 => {
    const [spunX, spunY, spunZ] = spin(across - thick / 2, up - high / 2, out + deep / 2);
    return [centreX + spunX, y + (sin * thick + cos * high) / 2 + spunY, centreZ + spunZ];
  };
  const [slideU, slideV] = [random(), random()];
  const base = mix(toRgb(book.colour), [0.5, 0.46, 0.4], 0.12 * random());
  const paper = mix([1, 1, 1], [0.8, 0.66, 0.46], random() * 0.8);

  const add = (pile: Pile, corners: readonly Vec3[], normal: Vec3, axes: readonly [number, number], colour: Rgb): void => {
    const facing = spin(...normal);
    pile.addFace(corners.map((corner) => place(...corner)), corners.map(() => facing), corners.map((corner) => [corner[axes[0]]! + slideU, corner[axes[1]]! + slideV]), colour);
  };
  const side = (pile: Pile, at: number, way: 1 | -1, [low, top]: readonly [number, number], [back, front]: readonly [number, number], colour: Rgb): void => {
    const corners: Vec3[] = [[at, low, front], [at, low, back], [at, top, back], [at, top, front]];
    add(pile, way === 1 ? corners : corners.toReversed(), [way, 0, 0], [2, 1], colour);
  };
  const level = (pile: Pile, at: number, way: 1 | -1, [left, right]: readonly [number, number], [back, front]: readonly [number, number], colour: Rgb): void => {
    const corners: Vec3[] = [[left, at, front], [right, at, front], [right, at, back], [left, at, back]];
    add(pile, way === 1 ? corners : corners.toReversed(), [0, way, 0], pile === pages ? [2, 0] : [0, 2], colour);
  };
  const rear = (pile: Pile, at: number, [left, right]: readonly [number, number], [low, top]: readonly [number, number], colour: Rgb): void =>
    add(pile, [[right, low, at], [left, low, at], [left, top, at], [right, top, at]], [0, 0, -1], pile === pages ? [1, 0] : [0, 1], colour);

  side(cover, 0, -1, [0, high], [-deep, hinge + LIP], base);
  side(cover, thick, 1, [0, high], [-deep, hinge + LIP], base);
  for (const [left, right] of [[0, board], [thick - board, thick]] as const) {
    level(cover, high, 1, [left, right], [-deep, hinge], base);
    level(cover, 0, -1, [left, right], [-deep, hinge], base);
    rear(cover, -deep, [left, right], [0, high], base);
  }
  if (inset > 0) {
    side(cover, board, 1, [0, high], [-deep, hinge], base);
    side(cover, thick - board, -1, [0, high], [-deep, hinge], base);
    rear(cover, hinge, [board, thick - board], [0, high], base);
  }
  level(pages, high - inset, 1, [board, thick - board], [inset - deep, hinge], paper);
  level(pages, inset, -1, [board, thick - board], [inset - deep, hinge], paper);
  rear(pages, inset - deep, [board, thick - board], [inset, high - inset], paper);

  const letters = Math.min(LETTERS / thick, 0.5) / 2;
  const across = [0, 0.14, 0.5 - letters, 0.5 + letters, 0.86, 1].filter((share, index, all) => index === 0 || share > all[index - 1]! + 0.01);
  const curve = across.map((share) => ({ at: share * thick, out: hinge + LIP + bulge * 4 * share * (1 - share), normal: spin(...facing(bulge * 4 * (2 * share - 1), thick)) }));
  const middle = across.findIndex((share) => share > 0.4 && share < 0.5);
  const stripes = paintSpine(random, base).filter((stripe, index, all) => stripe.to > (all[index - 1]?.to ?? 0) + 1e-6);
  let low = 0;
  for (const stripe of stripes) {
    const top = stripe.to * high;
    for (let index = 0; index < curve.length - 1; index += 1) {
      const [left, right] = [curve[index]!, curve[index + 1]!];
      const corners: Vec3[] = [[left.at, low, left.out], [right.at, low, right.out], [right.at, top, right.out], [left.at, top, left.out]];
      cover.addFace(corners.map((corner) => place(...corner)), [left.normal, right.normal, right.normal, left.normal], corners.map(([wide, up]) => [wide + slideU, up + slideV]), index === middle ? stripe.middle : stripe.sides);
    }
    low = top;
  }
  for (let index = 0; index < curve.length - 1; index += 1) {
    const [left, right] = [curve[index]!, curve[index + 1]!];
    for (const [at, way] of [[high, 1], [0, -1]] as const) {
      const corners: Vec3[] = [[left.at, at, left.out], [right.at, at, right.out], [right.at, at, hinge], [left.at, at, hinge]];
      add(cover, way === 1 ? corners : corners.toReversed(), [0, way, 0], [0, 2], base);
    }
  }
}

function facing(rise: number, run: number): Vec3 {
  const length = Math.sqrt(rise * rise + run * run);
  return [rise / length, 0, run / length];
}

export function drawBooks(books: readonly LaidBook[], material: string, paper: string, random: Random): readonly MadePart[] {
  const [cover, pages] = [new Pile(), new Pile()];
  for (const book of books) drawBook(book, cover, pages, random);
  return books.length === 0 ? [] : [{ material, ...cover }, { material: paper, ...pages }];
}
