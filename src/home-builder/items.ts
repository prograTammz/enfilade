import type { Item, Point } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import type { Columns, Span } from './columns.ts';

export interface PlacedItem {
  readonly item: Item;
  readonly columns: Columns;
  readonly way: Point;
  readonly low: number;
  readonly supported: number;
}

const BASE = 0.01;
export const SHELF_SLACK = 0.02;
const DEEPEST_SINK = 0.008;
const TOUCHED_SHARE = 0.9;

export const cellCentre = ({ item: { at }, columns: { cell, wide, deep }, way }: PlacedItem, column: number, row: number): Point => {
  const [across, back] = [(column + 0.5 - wide / 2) * cell, (row + 0.5 - deep / 2) * cell];
  return [at[0] + way[0] * across - way[1] * back, at[1] + way[1] * across + way[0] * back];
};

export function spansAt({ item: { at }, columns: { cell, wide, deep, spans }, way }: PlacedItem, [x, z]: Point): readonly Span[] {
  const [fromX, fromZ] = [x - at[0], z - at[1]];
  const column = Math.floor((fromX * way[0] + fromZ * way[1]) / cell + wide / 2);
  const row = Math.floor((fromZ * way[0] - fromX * way[1]) / cell + deep / 2);
  return column < 0 || column >= wide || row < 0 || row >= deep ? [] : spans[row * wide + column]!;
}

function baseOf(placed: PlacedItem): readonly Point[] {
  const { wide, spans } = placed.columns;
  return spans.flatMap(([lowest], index) => (lowest && lowest[0] <= BASE ? [cellCentre(placed, index % wide, Math.floor(index / wide))] : []));
}

function lower(placed: PlacedItem, onto: PlacedItem): PlacedItem {
  const base = baseOf(placed);
  const most = placed.item.height === undefined ? Infinity : placed.item.height + SHELF_SLACK;
  const surfaces = base.flatMap((point) => {
    const tops = spansAt(onto, point).map(([, high]) => high + onto.low).filter((top) => top <= most);
    return tops.length > 0 ? [Math.max(...tops)] : [];
  }).toSorted((a, b) => a - b);
  if (surfaces.length === 0) return { ...placed, low: placed.item.height ?? 0, supported: 0 };
  const highest = surfaces.at(-1)!;
  const low = Math.max(surfaces[Math.floor((surfaces.length - 1) * TOUCHED_SHARE)]!, highest - DEEPEST_SINK);
  return { ...placed, low, supported: surfaces.length / base.length };
}

const isFitted = ({ make }: Item): boolean => make?.kind === 'throw' || make?.kind === 'books';

export type ShapeOf = (item: Item, onto: PlacedItem | null) => Columns | null;

export function placeItems(items: readonly Item[], shapeOf: ShapeOf): readonly PlacedItem[] {
  const placed = new Map<string, PlacedItem>();
  const waiting = new Set(items);
  for (let before = -1; before !== placed.size; ) {
    before = placed.size;
    for (const item of waiting) {
      const onto = item.on === undefined ? null : placed.get(item.on);
      if (onto === undefined) continue;
      waiting.delete(item);
      const columns = shapeOf(item, onto);
      if (!columns) continue;
      const own: PlacedItem = { item, columns, way: wayOf(item.turn), low: item.height ?? 0, supported: 1 };
      if (!onto) placed.set(item.id, own);
      else placed.set(item.id, isFitted(item) ? { ...own, low: onto.low, supported: columns.top > 0 ? 1 : 0 } : lower(own, onto));
    }
  }
  return items.flatMap(({ id }) => placed.get(id) ?? []);
}
