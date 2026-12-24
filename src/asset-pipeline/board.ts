import type { Vec3 } from '../home-builder/surface.ts';
import type { Board } from '../scene-contract/home.ts';
import { joinParts, type MadePart } from './made-shape.ts';
import { buildPlank, type Axis } from './plank.ts';

const ROUND = 0.0015;
const TINY = 1e-6;

const cuts = (from: number, to: number, stops: readonly number[]): readonly number[] =>
  [from, ...stops.filter((stop) => stop > from + TINY && stop < to - TINY), to].toSorted((a, b) => a - b).filter((stop, index, all) => index === 0 || stop - all[index - 1]! > TINY);

export function makeBoard({ width, depth, tall, material, holes = [] }: Board): readonly MadePart[] {
  const longest = [width, tall, depth].reduce((best, size, axis, all) => (size > all[best]! ? axis : best), 0) as Axis;
  const [low, high]: [Vec3, Vec3] = [[-width / 2, 0, -depth / 2], [width / 2, tall, depth / 2]];
  if (holes.length === 0) return [buildPlank(material, low, high, Math.min(ROUND, width / 4, tall / 4, depth / 4), longest)];
  const across = cuts(low[0], high[0], holes.flatMap(({ at, width: wide }) => [at[0] - wide / 2, at[0] + wide / 2]));
  const along = cuts(low[2], high[2], holes.flatMap(({ at, depth: deep }) => [at[1] - deep / 2, at[1] + deep / 2]));
  const isHole = (x: number, z: number): boolean => holes.some(({ at, width: wide, depth: deep }) => Math.abs(x - at[0]) < wide / 2 && Math.abs(z - at[1]) < deep / 2);
  const pieces = across.slice(1).flatMap((right, column) => along.slice(1).flatMap((front, row): readonly MadePart[] => {
    const [left, back] = [across[column]!, along[row]!];
    return isHole((left + right) / 2, (back + front) / 2) ? [] : [buildPlank(material, [left, 0, back], [right, tall, front], 0, longest)];
  }));
  return joinParts(pieces);
}
