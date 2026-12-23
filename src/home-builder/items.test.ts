import { describe, expect, test } from 'vitest';
import type { Item, Point } from '../scene-contract/home.ts';
import { shapeOfBoxes, type Box } from './box-shape.ts';
import { buildColumns } from './columns.ts';
import { cellCentre, placeItems, spansAt, type PlacedItem } from './items.ts';

const SHELF: readonly Box[] = [0.1, 0.5, 0.9].map((height): Box => [-0.5, 0.5, height, height + 0.02, -0.15, 0.15]);
const SHAPES = new Map(
  Object.entries<readonly Box[]>({
    table: [[-0.6, 0.6, 0.71, 0.75, -0.4, 0.4]],
    shelf: SHELF,
    cup: [[-0.04, 0.04, 0, 0.09, -0.04, 0.04]],
    plate: [[-0.13, 0.13, 0, 0.02, -0.13, 0.13]],
    arrow: [[-0.1, 0.1, 0, 0.1, -0.5, 0.2], [-0.3, 0.3, 0, 0.1, 0.2, 0.5]],
  }).map(([name, boxes]) => [name, buildColumns(shapeOfBoxes(boxes))]),
);
const item = (id: string, model: string, at: Point, more: Partial<Item> = {}): Item => ({ id, model, room: 'room', at, turn: 0, ...more });
const place = (...items: readonly Item[]): Readonly<Record<string, PlacedItem>> => Object.fromEntries(placeItems(items, ({ model }) => SHAPES.get(model!) ?? null).map((placed) => [placed.item.id, placed]));

describe('placing items', () => {
  test('things stand on the floor, or on each other in any order', () => {
    const { cup, plate, table } = place(item('cup', 'cup', [2.1, 1], { on: 'plate' }), item('plate', 'plate', [2.1, 1], { on: 'table' }), item('table', 'table', [2, 1]));
    expect(table!.low).toBe(0);
    expect(plate!.low).toBeCloseTo(0.75, 4);
    expect(cup!.low).toBeCloseTo(0.77, 4);
    expect(cup!.supported).toBe(1);
  });

  test.each([[undefined, 0.92], [0.5, 0.52], [0.7, 0.52], [0.12, 0.12]])('on a shelf, a height of %s means the board at %s m', (height, low) => {
    const { cup } = place(item('shelf', 'shelf', [1, 1]), item('cup', 'cup', [1.2, 1], { on: 'shelf', ...(height === undefined ? {} : { height }) }));
    expect(cup!.low).toBeCloseTo(low, 4);
  });

  test('knows how much of the base hangs over the edge', () => {
    const { cup, plate } = place(item('table', 'table', [0, 0]), item('cup', 'cup', [0.6, 0], { on: 'table' }), item('plate', 'plate', [2, 0], { on: 'table' }));
    expect(cup!.supported).toBeCloseTo(0.5, 1);
    expect(plate!.supported).toBe(0);
  });

  test('a turn goes clockwise seen from above, and the front faces south at first', () => {
    const tip = (turn: number): readonly boolean[] => {
      const placed = place(item('arrow', 'arrow', [5, 5], { turn }))['arrow']!;
      return ([[5.25, 5.4], [4.6, 5.25], [4.75, 4.6], [5.4, 4.75]] as const).map((point) => spansAt(placed, point).length > 0);
    };
    expect(tip(0)).toEqual([true, false, false, false]);
    expect(tip(90)).toEqual([false, true, false, false]);
    expect(tip(180)).toEqual([false, false, true, false]);
    expect(tip(-90)).toEqual([false, false, false, true]);
  });

  test('finds its own cells back at any turn', () => {
    const placed = place(item('arrow', 'arrow', [3, 2], { turn: 37 }))['arrow']!;
    const { wide, spans } = placed.columns;
    spans.forEach((own, index) => expect(spansAt(placed, cellCentre(placed, index % wide, Math.floor(index / wide)))).toBe(own));
  });

  test('leaves out what stands on itself, on something missing, or has no shape', () => {
    expect(Object.keys(place(item('a', 'cup', [0, 0], { on: 'b' }), item('b', 'cup', [0, 0], { on: 'a' }), item('c', 'cup', [0, 0], { on: 'nothing' }), item('d', 'ghost', [0, 0]), item('e', 'cup', [0, 0])))).toEqual(['e']);
  });
});
