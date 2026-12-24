import { describe, expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Item, Point } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import type { Columns } from './columns.ts';
import { PLATE, placeFittings, type Fitting } from './fittings.ts';
import type { PlacedItem } from './items.ts';

type Loose = Record<string, any>;

function homeWith(change: (home: Loose) => void = () => {}): Home {
  const words: Loose = {
    format: 1,
    rooms: [
      { id: 'main', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.6, floor: 'oak' },
      { id: 'side', outline: [[5.12, 0], [8.12, 0], [8.12, 4], [5.12, 4]], height: 2.6, floor: 'oak' },
    ],
    openings: [
      { id: 'window', kind: 'window', wall: ['main', 0], at: 1, width: 3, height: 1.4, sill: 0.1 },
      { id: 'between', kind: 'door', wall: ['main', 1], at: 1.6, width: 0.8, height: 2.1, hinge: 'start', swing: 'in' },
      { id: 'front-door', kind: 'door', wall: ['main', 3], at: 1, width: 0.9, height: 2.1, hinge: 'end', swing: 'in' },
    ],
    items: [],
    materials: [{ id: 'oak', colour: '#806040', roughness: 0.7 }],
  };
  change(words);
  const { home, problems } = checkHome(JSON.stringify(words));
  if (!home) throw new Error(JSON.stringify(problems));
  return home;
}

const place = ({ room, side: index, at }: Fitting): Point => {
  const { from, along } = sidesOf(room.outline)[index]!;
  return [from[0] + along[0] * at, from[1] + along[1] * at];
};
const listed = (fittings: readonly Fitting[], kind: Fitting['kind'], room = 'main'): readonly Fitting[] => fittings.filter((one) => one.kind === kind && one.room.id === room);

function boxAt(id: string, at: Point, [wide, deep, top]: readonly [number, number, number], low = 0): PlacedItem {
  const cell = 0.02;
  const [columns, rows] = [Math.round(wide / cell), Math.round(deep / cell)];
  const outline: readonly Point[] = [[-wide / 2, -deep / 2], [wide / 2, -deep / 2], [wide / 2, deep / 2], [-wide / 2, deep / 2]];
  const own: Columns = { cell, wide: columns, deep: rows, spans: Array.from({ length: columns * rows }, () => [[0, top]] as const), outline, top };
  return { item: { id, room: 'main', at, turn: 0 } as Item, columns: own, way: [1, 0], low, supported: 1 };
}

describe('switches', () => {
  test('sit beside every door, on the side of its handle, in both rooms', () => {
    const fittings = placeFittings(homeWith(), []);
    const main = listed(fittings, 'switch').map(place);
    expect(main).toHaveLength(2);
    const [between, front] = [main.find(([x]) => x === 5)!, main.find(([x]) => x === 0)!];
    expect(between[1]).toBeGreaterThan(2.4 + 0.07);
    expect(between[1]).toBeLessThan(2.4 + 0.3);
    const [low, high] = [4 - 1.9, 4 - 1];
    expect(Math.min(Math.abs(front[1] - low), Math.abs(front[1] - high))).toBeLessThan(0.3);
    expect(front[1] < low || front[1] > high).toBe(true);
    const [side] = listed(fittings, 'switch', 'side').map(place);
    expect(side![0]).toBeCloseTo(5.12);
    expect(side![1]).toBeCloseTo(between[1]);
  });

  test('move along when something high stands there', () => {
    const wardrobe = boxAt('wardrobe', [4.7, 2.75], [0.6, 0.5, 2]);
    const [found] = listed(placeFittings(homeWith(), [wardrobe]), 'switch').filter(({ side }) => side === 1).map(place);
    expect(found![1] > 3 + PLATE / 2 || found![1] < 1.6).toBe(true);
  });

  test('stay above something low', () => {
    const chest = boxAt('chest', [4.7, 2.75], [0.6, 0.5, 0.8]);
    expect(listed(placeFittings(homeWith(), [chest]), 'switch').map(place)).toEqual(listed(placeFittings(homeWith(), []), 'switch').map(place));
  });
});

describe('sockets', () => {
  const sockets = (home: Home, items: readonly PlacedItem[] = []): readonly Point[] => listed(placeFittings(home, items), 'socket').map(place);

  test('sit along the walls, and never in a window or a door', () => {
    const found = sockets(homeWith());
    expect(found.length).toBeGreaterThanOrEqual(4);
    for (const [x, z] of found) {
      if (z === 0) expect(x < 1 || x > 4).toBe(true);
      if (x === 5) expect(z < 1.6 || z > 2.4).toBe(true);
    }
  });

  test('never sit behind an open door, even when no other place is left', () => {
    const onNorthWall = (doorAt: number): number => sockets(homeWith((words) => {
      Object.assign(words.openings[0], { at: 0.2, width: 3.9 });
      words.openings[1].at = doorAt;
    })).filter(([, z]) => z === 0).length;
    expect([onNorthWall(1.6), onNorthWall(0.1)]).toEqual([1, 0]);
  });

  test('never sit inside furniture', () => {
    const bench = boxAt('bench', [2.5, 3.8], [3, 0.4, 0.5]);
    for (const [x, z] of sockets(homeWith(), [bench])) if (z === 4) expect(x < 1 - PLATE / 2 || x > 4 + PLATE / 2).toBe(true);
    expect(sockets(homeWith(), [bench]).some(([, z]) => z === 4)).toBe(true);
  });

  test('are left out when a room asks for none', () => {
    const home = homeWith((words) => (words.rooms[0].fittings = null));
    expect(placeFittings(home, []).filter(({ room }) => room.id === 'main')).toEqual([]);
    expect(placeFittings(home, []).length).toBeGreaterThan(0);
  });
});

test('the same home always gets the same fittings', () => {
  const items = [boxAt('bench', [2.5, 3.8], [3, 0.4, 0.5])];
  expect(placeFittings(homeWith(), items)).toEqual(placeFittings(homeWith(), items));
});
