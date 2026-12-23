import type { Point } from '../scene-contract/home.ts';
import { signedArea } from '../scene-contract/plan.ts';
import { wrapAround, type Columns } from './columns.ts';

export interface Piece {
  readonly outline: readonly Point[];
  readonly low: number;
  readonly high: number;
}

type Cell = readonly [column: number, row: number, low: number, high: number];

const STEPPED_OVER = 0.05;
const HEAD = 1.75;
const TIGHT = 1.12;
const TOO_SMALL_TO_ENTER = 0.05;
const MOST_CUTS = 4;
const CUT_STEP = 4;
const STRAIGHT = 0.004;

function simplify(outline: readonly Point[]): readonly Point[] {
  let kept = outline;
  for (let index = 0; kept.length > 3 && index < kept.length; ) {
    const [before, at, after] = [kept.at(index - 1)!, kept[index]!, kept[(index + 1) % kept.length]!];
    const way: Point = [after[0] - before[0], after[1] - before[1]];
    const away = Math.abs(way[0] * (at[1] - before[1]) - way[1] * (at[0] - before[0])) / Math.sqrt(way[0] * way[0] + way[1] * way[1]);
    if (away < STRAIGHT) kept = kept.toSpliced(index, 1);
    else index += 1;
  }
  return kept;
}

export function findWalkPieces({ cell, wide, deep, spans }: Columns, floor = 0): readonly Piece[] {
  const cells = spans.flatMap((own, index): readonly Cell[] => {
    const inTheWay = own.filter(([low, high]) => high + floor > STEPPED_OVER && low + floor < HEAD);
    return inTheWay.length === 0 ? [] : [[index % wide, Math.floor(index / wide), inTheWay[0]![0], inTheWay.at(-1)![1]]];
  });
  const outlineOf = (group: readonly Cell[]): readonly Point[] => {
    const ends = new Map<number, readonly [number, number]>();
    for (const [column, row] of group) {
      const [left, right] = ends.get(row) ?? [column, column];
      ends.set(row, [Math.min(left, column), Math.max(right, column)]);
    }
    return wrapAround([...ends].flatMap(([row, [left, right]]) => [row, row + 1].flatMap((z) => [left, right + 1].map((x): Point => [(x - wide / 2) * cell, (z - deep / 2) * cell]))));
  };
  const areaOf = (group: readonly Cell[]): number => (group.length === 0 ? 0 : Math.abs(signedArea(outlineOf(group))));
  const cut = (group: readonly Cell[], cutsLeft: number): readonly (readonly Cell[])[] => {
    const filled = group.length * cell * cell;
    if (cutsLeft === 0 || areaOf(group) <= Math.max(filled * TIGHT, filled + TOO_SMALL_TO_ENTER)) return [group];
    let best = { area: Infinity, parts: [group] as readonly (readonly Cell[])[] };
    for (const axis of [0, 1] as const) {
      for (let at = CUT_STEP; at < (axis === 0 ? wide : deep); at += CUT_STEP) {
        const parts = [group.filter((one) => one[axis] < at), group.filter((one) => one[axis] >= at)];
        const area = areaOf(parts[0]!) + areaOf(parts[1]!);
        if (parts.every((part) => part.length > 0) && area < best.area) best = { area, parts };
      }
    }
    return best.parts.length === 1 ? [group] : best.parts.flatMap((part) => cut(part, cutsLeft - 1));
  };
  if (cells.length === 0) return [];
  return cut(cells, MOST_CUTS).map((group) => ({ outline: simplify(outlineOf(group)), low: Math.min(...group.map(([, , low]) => low)), high: Math.max(...group.map(([, , , high]) => high)) }));
}
