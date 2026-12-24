import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf } from '../scene-contract/plan.ts';
import { USUAL_CASING, USUAL_SKIRTING } from '../scene-contract/trim.ts';
import type { MadePart } from './made-shape.ts';
import { buildTrim, SKIRTING_THICKNESS } from './trim.ts';

type Loose = Record<string, any>;

function homeWith(change: (home: Loose) => void, name = 'plain'): Home {
  const words = JSON.parse(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8'));
  for (const room of words.rooms) delete room.skirting;
  for (const opening of words.openings) delete opening.casing;
  change(words);
  return checkHome(JSON.stringify(words)).home!;
}

const cornersOf = ({ positions }: MadePart): readonly (readonly [number, number, number])[] => Array.from({ length: positions.length / 3 }, (_, index) => [positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!]);
const partsOf = (home: Home, room: string): readonly MadePart[] => buildTrim(home).find((one) => one.room === room)!.parts;
const reachesFloorOnly = (part: MadePart): boolean => Math.max(...cornersOf(part).map(([, y]) => y)) <= USUAL_SKIRTING.height + 1e-9;

describe.each(['plain', 'slanted'])('skirting boards in the %s home', (name) => {
  const home = homeWith(() => {}, name);

  test('stand inside every room, flat against its walls', () => {
    for (const { id, outline } of home.rooms) {
      const boards = partsOf(home, id).filter(reachesFloorOnly);
      expect(boards.length).toBeGreaterThanOrEqual(outline.length);
      for (const [x, y, z] of boards.flatMap(cornersOf)) {
        const fromWall = Math.min(...sidesOf(outline).map((side) => distanceToSide([x, z], side)));
        expect(fromWall < 1e-6 || isInside([x, z], outline)).toBe(true);
        expect(fromWall).toBeLessThan(SKIRTING_THICKNESS + 1e-6);
        expect(y).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test('meet without a gap in every corner', () => {
    for (const { id, outline } of home.rooms) {
      const boards = partsOf(home, id).filter(reachesFloorOnly);
      outline.forEach(([cornerX, cornerZ]) => {
        const front = (part: MadePart): readonly string[] =>
          cornersOf(part).filter(([x, y, z]) => y === 0 && Math.hypot(x - cornerX, z - cornerZ) < 0.06 && Math.hypot(x - cornerX, z - cornerZ) > 1e-6).map(([x, , z]) => [x, z].map((metres) => metres.toFixed(6)).join());
        const ends = boards.map((board) => new Set(front(board))).filter((places) => places.size > 0);
        expect(ends).toHaveLength(2);
        expect(ends[0]).toEqual(ends[1]);
      });
    }
  });
});

test('a skirting board stops at the casing of a door, and the casing goes around the opening', () => {
  const home = homeWith(() => {});
  const door = home.openings.find(({ kind }) => kind === 'door')!;
  const room = home.rooms.find(({ id }) => id === door.wall[0])!;
  const side = sidesOf(room.outline)[door.wall[1]]!;
  const alongWall = ([x, , z]: readonly [number, number, number]): number => (x - side.from[0]) * side.along[0] + (z - side.from[1]) * side.along[1];
  const isOnWall = ([x, , z]: readonly [number, number, number]): boolean => distanceToSide([x, z], side) < 0.02;
  const parts = partsOf(home, room.id);
  const boards = parts.filter(reachesFloorOnly).filter((part) => cornersOf(part).every(isOnWall)).map((part) => cornersOf(part).map(alongWall));
  for (const board of boards) expect(Math.max(...board) <= door.at - USUAL_CASING.width + 1e-6 || Math.min(...board) >= door.at + door.width + USUAL_CASING.width - 1e-6).toBe(true);
  const casing = parts.find((part) => !reachesFloorOnly(part) && cornersOf(part).every(isOnWall))!;
  expect(Math.max(...cornersOf(casing).map(([, y]) => y))).toBeCloseTo(door.height + USUAL_CASING.width, 6);
  const middle = cornersOf(casing).filter(([, y]) => y < door.height - 1e-6).map(alongWall);
  expect(middle.every((place) => place <= door.at + 1e-6 || place >= door.at + door.width - 1e-6)).toBe(true);
});

test('a home that wants none gets none', () => {
  const home = homeWith((words) => {
    for (const room of words['rooms']) room.skirting = null;
    for (const opening of words['openings']) if (opening.kind !== 'window') opening.casing = null;
  });
  expect(buildTrim(home).flatMap(({ parts }) => parts)).toEqual([]);
});

test('sizes and materials come from the home file', () => {
  const home = homeWith((words) => (words['rooms'][0].skirting = { height: 0.15, material: 'oak' }));
  const boards = partsOf(home, home.rooms[0]!.id).filter(({ material }) => material === 'oak');
  expect(Math.max(...boards.flatMap(cornersOf).map(([, y]) => y))).toBeCloseTo(0.15, 6);
});
