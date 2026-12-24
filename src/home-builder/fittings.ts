import { findSwing, LEAF_THICKNESS, type Swing } from '../scene-contract/doors.ts';
import type { Home, Point, Room } from '../scene-contract/home.ts';
import { along, distanceToSide, dot, isInside, minus, sidesOf, type Side } from '../scene-contract/plan.ts';
import { casingOf, fittingsOf } from '../scene-contract/trim.ts';
import { spansAt, type PlacedItem } from './items.ts';
import { findHoles, type Hole } from './openings.ts';
import type { Rectangle, Vec3 } from './surface.ts';
import { lengthOf } from '../scene-contract/length.ts';

export interface Fitting {
  readonly kind: 'switch' | 'socket';
  readonly room: Room;
  readonly side: number;
  readonly at: number;
  readonly height: number;
}

export const PLATE = 0.081;

export function placeOf({ room, side, at, height }: Fitting): Vec3 {
  const [x, z] = along(sidesOf(room.outline)[side]!, at);
  return [x, height, z];
}

const HEIGHTS = { switch: 1.05, socket: 0.3 } as const;
const FROM_CASING = 0.1;
const FROM_CORNER = 0.12;
const AROUND = 0.02;
const STEP = 0.05;
const FARTHEST = 0.8;
const EVERY = 3.5;
const SHORTEST = 1.2;
const IN_FRONT = [0.005, 0.03, 0.06, 0.1, 0.15];
const FROM_WATER = 0.6;
const HALF = PLATE / 2;

interface Wall {
  readonly room: Room;
  readonly index: number;
  readonly side: Side;
  readonly openings: readonly (Rectangle & { readonly hole: Hole })[];
}

const wallsOf = (room: Room, holes: readonly Hole[]): readonly Wall[] =>
  sidesOf(room.outline).map((side, index) => ({
    room,
    index,
    side,
    openings: holes.flatMap((hole) => {
      const edge = (casingOf(hole.opening)?.width ?? 0) + AROUND;
      const { opening, low, high, beyond } = hole;
      const seen = hole.room === room && opening.wall[1] === index ? [opening.at, opening.at + opening.width] : beyond?.room === room && beyond.side === index ? [beyond.from, beyond.to] : null;
      return seen ? [{ hole, left: seen[0]! - edge, right: seen[1]! + edge, low: low - edge, high: high + edge }] : [];
    }),
  }));

function isBehindDoor(point: Point, room: Room, { hinge, closed, into, width, opens, room: turnsInto }: Swing): boolean {
  if (!opens || turnsInto !== room) return false;
  const from = minus(point, hinge);
  return dot(from, closed) > -LEAF_THICKNESS * 2 && dot(from, into) > 0 && lengthOf(...from) < width + HALF;
}

const isTaken = (point: Point, height: number, placed: PlacedItem): boolean => spansAt(placed, point).some(([from, to]) => from + placed.low < height + HALF && to + placed.low > height - HALF);

const isWet = ({ item: { make } }: PlacedItem): boolean => make?.kind === 'shower';

export function placeFittings(home: Home, placed: readonly PlacedItem[]): readonly Fitting[] {
  const holes = findHoles(home);
  const swings = home.openings.filter((opening) => opening.kind === 'door').map((door) => findSwing(door, home.rooms));
  return home.rooms.flatMap((room) => {
    if (!fittingsOf(room)) return [];
    const walls = wallsOf(room, holes);
    const near = placed.filter(({ item }) => item.room === room.id);
    const chosen: Fitting[] = [];
    const isFree = (kind: Fitting['kind'], { index, side, openings }: Wall, at: number): boolean => {
      const height = HEIGHTS[kind];
      if (at < FROM_CORNER || at > side.length - FROM_CORNER) return false;
      if (openings.some(({ left, right, low, high }) => at + HALF > left && at - HALF < right && height + HALF > low && height - HALF < high)) return false;
      if (chosen.some((other) => other.side === index && other.height === height && Math.abs(other.at - at) < PLATE * 2)) return false;
      return [-HALF, 0, HALF].every((across) => IN_FRONT.every((deep) => {
        const point = along(side, at + across, -deep);
        return isInside(point, room.outline) && !swings.some((swing) => isBehindDoor(point, room, swing)) && !near.some((one) => isTaken(point, height, one)) && !(kind === 'socket' && near.some((one) => isWet(one) && isNear(point, one)));
      }));
    };
    const add = (kind: Fitting['kind'], candidates: readonly (readonly [Wall, number])[]): void => {
      const found = candidates.find(([wall, at]) => isFree(kind, wall, at));
      if (found) chosen.push({ kind, room, side: found[0].index, at: found[1], height: HEIGHTS[kind] });
    };
    for (const wall of walls) {
      for (const { hole, left, right } of wall.openings) {
        const swing = swings.find(({ id }) => id === hole.opening.id);
        if (!swing) continue;
        const steps = Array.from({ length: Math.round(FARTHEST / STEP) + 1 }, (_, step) => FROM_CASING - AROUND + step * STEP);
        const [before, after] = [walls.at(wall.index - 1)!, walls[(wall.index + 1) % walls.length]!];
        const low = [...steps.map((step) => [wall, left - step] as const), ...steps.map((step) => [before, before.side.length - FROM_CORNER - step] as const)];
        const high = [...steps.map((step) => [wall, right + step] as const), ...steps.map((step) => [after, FROM_CORNER + step] as const)];
        const hingeAt = dot(minus(swing.hinge, wall.side.from), wall.side.along);
        add('switch', Math.abs(hingeAt - left) < Math.abs(hingeAt - right) ? [...high, ...low] : [...low, ...high]);
      }
    }
    for (const wall of walls) {
      const { length } = wall.side;
      if (length < SHORTEST) continue;
      const count = Math.max(Math.round(length / EVERY), 1);
      for (let index = 0; index < count; index += 1) {
        const [middle, reach] = [((index + 0.5) * length) / count, length / count / 2];
        const steps = Array.from({ length: Math.floor(reach / STEP) }, (_, step) => (step + 1) * STEP);
        add('socket', [middle, ...steps.flatMap((step) => [middle - step, middle + step])].map((at) => [wall, at] as const));
      }
    }
    return chosen;
  });
}

function isNear(point: Point, { item: { at }, columns: { outline }, way }: PlacedItem): boolean {
  const corners = outline.map(([x, z]): Point => [at[0] + way[0] * x - way[1] * z, at[1] + way[1] * x + way[0] * z]);
  return isInside(point, corners) || sidesOf(corners).some((side) => distanceToSide(point, side) < FROM_WATER);
}
