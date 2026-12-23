import { distanceToSolid, type Block, type Obstacle } from '../physics/solids.ts';
import { BODY, reachesBody } from '../physics/world.ts';
import type { Home, Point, Problem } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';

const STEP = 0.05;
const CLEARANCE = BODY.radius + 0.02;
const LEAST_SHARE = 0.5;
const LEAST_WAY = 0.6;

interface Grid {
  readonly wide: number;
  readonly deep: number;
  placeOf(index: number): Point;
  cellsNear(solid: Obstacle): readonly number[];
}

function createGrid({ rooms }: Home): Grid {
  const corners = rooms.flatMap(({ outline }) => outline);
  const [left, back] = [0, 1].map((axis) => Math.min(...corners.map((corner) => corner[axis]!)) - 1) as [number, number];
  const [right, front] = [0, 1].map((axis) => Math.max(...corners.map((corner) => corner[axis]!)) + 1) as [number, number];
  const [wide, deep] = [Math.ceil((right - left) / STEP), Math.ceil((front - back) / STEP)];
  const placeOf = (index: number): Point => [left + ((index % wide) + 0.5) * STEP, back + (Math.floor(index / wide) + 0.5) * STEP];
  return {
    wide,
    deep,
    placeOf,
    cellsNear(solid) {
      const points = 'outline' in solid ? solid.outline : [[solid.centre[0], solid.centre[2]] as const];
      const reach = CLEARANCE + ('outline' in solid ? 0 : Math.hypot(solid.half[0], solid.half[2]));
      const range = (axis: 0 | 1, start: number, most: number): readonly [number, number] => {
        const values = points.map((point) => point[axis]);
        return [Math.max(Math.floor((Math.min(...values) - reach - start) / STEP), 0), Math.min(Math.ceil((Math.max(...values) + reach - start) / STEP), most - 1)];
      };
      const [[fromX, toX], [fromZ, toZ]] = [range(0, left, wide), range(1, back, deep)];
      const near: number[] = [];
      for (let row = fromZ; row <= toZ; row += 1) for (let column = fromX; column <= toX; column += 1) if (distanceToSolid(placeOf(row * wide + column), solid) < CLEARANCE) near.push(row * wide + column);
      return near;
    },
  };
}

function flood({ wide, deep }: Grid, blockers: Uint16Array, start: number): Uint8Array {
  const reached = new Uint8Array(wide * deep);
  const waiting = [start];
  reached[start] = 1;
  for (let index = waiting.pop(); index !== undefined; index = waiting.pop()) {
    const column = index % wide;
    for (const next of [column > 0 ? index - 1 : -1, column < wide - 1 ? index + 1 : -1, index - wide, index + wide]) {
      if (next < 0 || next >= reached.length || reached[next] === 1 || blockers[next]! > 0) continue;
      reached[next] = 1;
      waiting.push(next);
    }
  }
  return reached;
}

export function findBlockedRooms(home: Home, walls: readonly Obstacle[], furniture: readonly Block[], start: Point): readonly Problem[] {
  if (furniture.length === 0) return [];
  const grid = createGrid(home);
  const blockers = new Uint16Array(grid.wide * grid.deep);
  const change = (cells: readonly number[], by: number): void => cells.forEach((cell) => (blockers[cell]! += by));
  walls.filter(reachesBody).forEach((wall) => change(grid.cellsNear(wall), 1));
  const floor = Array.from(blockers, (count, index) => ({ index, place: grid.placeOf(index), isFree: count === 0 }))
    .filter(({ isFree }) => isFree)
    .map(({ index, place }) => ({ index, room: home.rooms.findIndex(({ outline }) => isInside(place, outline)), away: (place[0] - start[0]) ** 2 + (place[1] - start[1]) ** 2 }))
    .filter(({ room }) => room >= 0)
    .toSorted((a, b) => a.away - b.away || a.index - b.index);
  const walk = (): Uint8Array => {
    const first = floor.find(({ index }) => blockers[index] === 0);
    return first ? flood(grid, blockers, first.index) : new Uint8Array(blockers.length);
  };
  const empty = walk();
  const findShares = (): readonly number[] => {
    const reached = walk();
    const [before, left, found] = [0, 1, 2].map(() => home.rooms.map(() => 0)) as [number[], number[], number[]];
    for (const { index, room } of floor) {
      if (empty[index] === 0) continue;
      before[room]! += 1;
      if (blockers[index]! > 0) continue;
      left[room]! += 1;
      found[room]! += reached[index]!;
    }
    return before.map((count, room) => (count === 0 ? 1 : found[room]! / Math.max(left[room]!, 1)));
  };

  const cellsOf = new Map([...Map.groupBy(furniture, ({ id }) => id)].map(([id, blocks]) => [id, blocks.flatMap(grid.cellsNear)]));
  for (const cells of cellsOf.values()) change(cells, 1);
  const shares = findShares();
  if (shares.every((share) => share >= LEAST_SHARE)) return [];
  const without = [...cellsOf].map(([id, cells]) => {
    change(cells, -1);
    const found = findShares();
    change(cells, 1);
    return { id, found };
  });
  return home.rooms.flatMap((room, index): readonly Problem[] => {
    if (shares[index]! >= LEAST_SHARE) return [];
    const problem = `Only ${Math.round(shares[index]! * 100)}% of the free floor of "${room.id}" can be reached on foot.`;
    const { id, found } = without.reduce((best, one) => (one.found[index]! > best.found[index]! ? one : best));
    if (found[index]! < LEAST_SHARE) return [{ item: room.id, problem, fix: `Several items block the way. Leave at least ${LEAST_WAY} m between things that visitors walk past.` }];
    return [{ item: id, problem: `It blocks the way. ${problem}`, fix: `Move "${id}" so that at least ${LEAST_WAY} m stays free beside it.` }];
  });
}
