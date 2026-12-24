import { describe, expect, test } from 'vitest';
import type { Home, Opening, Room } from '../scene-contract/home.ts';
import { buildHome } from './build-home.ts';
import { findDaylight } from './daylight.ts';

const room = (id: string, left: number): Room => ({ id, outline: [[left, 0], [left + 3, 0], [left + 3, 3], [left, 3]], height: 2.6, floor: 'oak' });
const ROOMS = [room('living', 0), room('hallway', 3.12), room('bathroom', 6.24), room('bedroom', 9.36)];
const between = (id: string, owner: string, kind: 'door' | 'passage'): Opening => ({ id, wall: [owner, 1], at: 1, width: 0.9, height: 2.1, kind, ...(kind === 'door' ? { hinge: 'start', swing: 'in' } : {}) }) as Opening;
const window = (id: string, wall: readonly [string, number]): Opening => ({ id, kind: 'window', wall, at: 1, width: 1, height: 1, sill: 1 });
const plan = (...openings: readonly Opening[]) => {
  const home = { rooms: ROOMS, openings } as unknown as Home;
  return findDaylight(ROOMS, buildHome(home));
};

const WHOLE = plan(window('west', ['living', 3]), window('east', ['bedroom', 1]), between('first', 'living', 'door'), between('second', 'hallway', 'door'), between('third', 'bathroom', 'door'));

describe('daylight behind doors', () => {
  test('comes from the rooms that have a window', () => {
    expect(WHOLE.sources).toEqual([['living'], ['bedroom']]);
    expect(plan(between('first', 'living', 'door')).sources).toEqual([]);
  });

  test('counts rooms without a door between them as one', () => {
    expect(plan(window('west', ['living', 3]), between('first', 'living', 'passage'), between('second', 'hallway', 'door')).sources).toEqual([['living', 'hallway']]);
  });

  test('can only be shut out by a door between two rooms', () => {
    const front: Opening = { id: 'front', kind: 'door', wall: ['living', 0], at: 1, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' };
    expect(WHOLE.canBeShutOut).toBe(true);
    expect(plan(window('west', ['living', 3]), front, between('first', 'living', 'passage')).canBeShutOut).toBe(false);
    expect(plan(between('first', 'living', 'door')).canBeShutOut).toBe(false);
  });

  test('stops at a closed door, and passes an open one', () => {
    const sharesAt = (turns: readonly number[]): readonly number[] => ROOMS.map(({ id }) => WHOLE.reachFrom(['living'], turns).get(id) ?? 0);
    expect(sharesAt([])).toEqual([1, 0, 0, 0]);
    expect(sharesAt([0, 1, 1])).toEqual([1, 0, 0, 0]);
    expect(sharesAt([1, 0, 1])).toEqual([1, 1, 0, 0]);
    expect(sharesAt([1, 1, 1])).toEqual([1, 1, 1, 1]);
  });

  test('grows slowly while a door opens, and every door on the way takes its part', () => {
    const [ajar, half] = [0.1, 0.5].map((turn) => WHOLE.reachFrom(['living'], [turn, 1]).get('hallway')!) as [number, number];
    expect(ajar).toBeLessThan(0.03);
    expect(half).toBeCloseTo(0.4);
    expect(WHOLE.reachFrom(['living'], [0.5, 0.5]).get('bathroom')).toBeCloseTo(0.16);
  });

  test('takes the most open way when there are two', () => {
    expect(WHOLE.reachFrom(['bedroom'], [1, 0, 1]).get('hallway')).toBe(0);
    const ring = plan(window('west', ['living', 3]), between('first', 'living', 'door'), between('other', 'living', 'passage'));
    expect(ring.reachFrom(['living'], [0]).get('hallway')).toBe(1);
  });
});
