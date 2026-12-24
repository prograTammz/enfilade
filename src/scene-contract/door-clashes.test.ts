import { describe, expect, test } from 'vitest';
import { checkHome } from './check-home.ts';
import { findSwing, LEAF_THICKNESS, leafPoint } from './doors.ts';
import { USUAL_SUN, type Door, type Home, type Point } from './home.ts';

const DOOR: Door = { id: 'door', kind: 'door', wall: ['left', 1], at: 1, width: 0.8, height: 2.1, hinge: 'start', swing: 'in' };

function twoRooms(doors: readonly Door[], right: readonly Point[] = [[4.12, 0], [8, 0], [8, 4], [4.12, 4]]): Home {
  return {
    format: 1,
    rooms: [
      { id: 'left', outline: [[0, 0], [4, 0], [4, 4], [0, 4]], height: 2.7, floor: 'oak' },
      { id: 'right', outline: right, height: 2.7, floor: 'oak' },
    ],
    openings: doors,
    items: [],
    materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }],
    times: [{ id: 'day', sun: USUAL_SUN }],
    lamps: [],
  };
}

const problemsOf = (home: Home) => checkHome(JSON.stringify(home)).problems;

test.each([
  ['start', 'in', [4, 1], [3.2, 1]],
  ['end', 'in', [4, 1.8], [3.2, 1.8]],
  ['start', 'out', [4.12, 1], [4.92, 1]],
  ['end', 'out', [4.12, 1.8], [4.92, 1.8]],
] as const)('hinge at the %s, swinging %s, opens to a right angle', (hinge, swing, at, open) => {
  const found = findSwing({ ...DOOR, hinge, swing }, twoRooms([]).rooms);
  const close = (point: Point, wanted: Point): void => point.forEach((value, axis) => expect(value).toBeCloseTo(wanted[axis]!));
  close(found.hinge, at);
  close(leafPoint(found, 0, 0.8, 0), [at[0], hinge === 'start' ? 1.8 : 1]);
  close(leafPoint(found, 1, 0.8, 0), open);
  close(leafPoint(found, 0, 0, LEAF_THICKNESS), [swing === 'in' ? 4 + LEAF_THICKNESS : 4.12 - LEAF_THICKNESS, at[1]]);
  expect(found.opens).toBe(true);
  expect([found.room.id, found.beyond?.id]).toEqual(swing === 'in' ? ['left', 'right'] : ['right', 'left']);
});

describe('a door that hits something', () => {
  test('is fine with space on every side', () => {
    for (const hinge of ['start', 'end'] as const) for (const swing of ['in', 'out'] as const) expect(problemsOf(twoRooms([{ ...DOOR, hinge, swing }]))).toEqual([]);
  });

  test('is told which side it hits in a narrow room, and which way it fits', () => {
    const [problem, ...others] = problemsOf(twoRooms([{ ...DOOR, swing: 'out' }], [[4.12, 0], [4.82, 0], [4.82, 4], [4.12, 4]]));
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ item: 'door', problem: 'The door hits side 1 of "right" when it opens.', fix: 'Set "swing" to "in".' });
  });

  test('is told when its handle hits the wall beside the hinges', () => {
    const [problem] = problemsOf(twoRooms([{ ...DOOR, at: 0 }]));
    expect(problem).toMatchObject({ problem: 'The door hits side 0 of "left" when it opens.', fix: 'Set "hinge" to "end".' });
    expect(problemsOf(twoRooms([{ ...DOOR, at: 0.08 }]))).toEqual([]);
  });

  test('is told when it can hit a door around the corner', () => {
    const below = { id: 'below', outline: [[0, 4.12], [4, 4.12], [4, 8], [0, 8]] as const, height: 2.7, floor: 'oak' };
    const home = twoRooms([{ ...DOOR, at: 3.1 }, { ...DOOR, id: 'other', wall: ['left', 2], at: 0.1, hinge: 'end' }]);
    const [problem, ...others] = problemsOf({ ...home, rooms: [...home.rooms, below] });
    expect(others).toEqual([]);
    expect(problem).toMatchObject({ item: 'other', problem: 'The door can hit the door "door" when both open.', fix: 'Set "swing" to "out".' });
  });

  test('does not matter for a door that leads outside, because it stays closed', () => {
    const front: Door = { ...DOOR, id: 'front', wall: ['left', 3], at: 3.1 };
    expect(problemsOf(twoRooms([DOOR, front]))).toEqual([]);
  });
});
