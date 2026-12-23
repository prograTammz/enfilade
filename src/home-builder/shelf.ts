import type { Point } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { spansAt, SHELF_SLACK, type PlacedItem } from './items.ts';

export interface Board {
  readonly height: number;
  readonly clear: number;
  readonly from: number;
  readonly to: number;
  readonly front: number;
  readonly deep: number;
}

export interface WantedBoards {
  readonly at: Point;
  readonly turn: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number | undefined;
}

const CELL = 0.01;
const LEVEL = 0.003;
export const LEAST_CLEAR = 0.19;
export const LEAST_DEEP = 0.11;
const LEAST_WIDE = 0.15;
const LEAST_SHARE = 0.4;
const NEARLY_ALL = 0.9;

interface Surface {
  readonly column: number;
  readonly row: number;
  readonly top: number;
  readonly clear: number;
}

function groupByHeight(surfaces: readonly Surface[]): readonly (readonly Surface[])[] {
  const groups: Surface[][] = [];
  for (const surface of surfaces.toSorted((a, b) => a.top - b.top)) {
    const last = groups.at(-1);
    if (last && surface.top - last[0]!.top <= LEVEL) last.push(surface);
    else groups.push([surface]);
  }
  return groups;
}

function findRun(isFree: readonly boolean[]): { readonly start: number; readonly length: number } {
  let best = { start: 0, length: 0 };
  let start = 0;
  isFree.forEach((free, column) => {
    if (!free) start = column + 1;
    else if (column + 1 - start > best.length) best = { start, length: column + 1 - start };
  });
  return best;
}

function fitBoard(surfaces: readonly Surface[], wide: number, rows: number, most: number): Board | null {
  if (surfaces.length * CELL * CELL < LEAST_WIDE * LEAST_DEEP) return null;
  const free = new Uint8Array(wide * rows);
  for (const { column, row } of surfaces) free[row * wide + column] = 1;
  const behind = new Uint16Array(wide * rows);
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < wide; column += 1) behind[row * wide + column] = free[row * wide + column]! * (1 + (row > 0 ? behind[(row - 1) * wide + column]! : 0));
  for (let deep = Math.round(most / CELL) + 1; deep > Math.round(LEAST_DEEP / CELL); deep -= 1) {
    const runs = Array.from({ length: rows }, (_, row) => ({ row, ...findRun(Array.from({ length: wide }, (_, column) => behind[row * wide + column]! >= deep)) }));
    const longest = Math.max(...runs.map(({ length }) => length));
    if (longest * CELL < LEAST_WIDE) continue;
    const { row, start, length } = runs.findLast((run) => run.length >= longest * NEARLY_ALL)!;
    const used = surfaces.filter((one) => one.row <= row && one.row > row - deep && one.column >= start && one.column < start + length);
    return {
      height: Math.max(...used.map(({ top }) => top)),
      clear: Math.min(...used.map(({ clear }) => clear)),
      from: (start + 0.5 - wide / 2) * CELL,
      to: (start + length - 0.5 - wide / 2) * CELL,
      front: (row + 0.5 - rows / 2) * CELL,
      deep: (deep - 1) * CELL,
    };
  }
  return null;
}

export function findBoards(onto: PlacedItem, { at, turn, width, depth, height }: WantedBoards): readonly Board[] {
  const [cos, sin] = wayOf(turn);
  const { cell, wide: ontoWide, deep: ontoDeep } = onto.columns;
  const [offX, offZ] = [onto.item.at[0] - at[0], onto.item.at[1] - at[1]];
  const reach = (Math.sqrt(ontoWide * ontoWide + ontoDeep * ontoDeep) * cell) / 2 + Math.sqrt(offX * offX + offZ * offZ);
  const [wide, rows] = [Math.floor(width / CELL + 1e-6), Math.ceil((reach * 2) / CELL)];
  const surfaces = Array.from({ length: wide * rows }, (_, index) => [index % wide, Math.floor(index / wide)] as const).flatMap(([column, row]) => {
    const [x, z] = [(column + 0.5 - wide / 2) * CELL, (row + 0.5 - rows / 2) * CELL];
    const spans = spansAt(onto, [at[0] + cos * x - sin * z, at[1] + sin * x + cos * z]);
    return spans.map(([, top], index): Surface => ({ column, row, top, clear: (spans[index + 1]?.[0] ?? Infinity) - top })).filter(({ clear }) => clear >= LEAST_CLEAR);
  });
  const boards = groupByHeight(surfaces).flatMap((group) => fitBoard(group, wide, rows, depth) ?? []);
  if (height !== undefined) return boards.filter((board) => board.height + onto.low <= height + SHELF_SLACK).slice(-1);
  const widest = Math.max(...boards.map(({ from, to }) => to - from));
  const covered = boards.filter(({ clear, from, to }) => clear < Infinity && to - from >= widest * LEAST_SHARE);
  return covered.length > 0 ? covered : boards.slice(-1);
}
