import { findSwing, HANDLE_FROM_EDGE, HANDLE_REACH, LEAF_THICKNESS, leafOutline, leafPoint, type Swing } from './doors.ts';
import type { Door, Point, Problem, Room } from './home.ts';
import { distanceToSide, dot, isInside, minus, overlaps, sidesOf } from './plan.ts';
import { lengthOf } from './length.ts';

const SLACK = 0.01;
const SAMPLE = 0.05;
const TURNS = [0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];

function pointsOfLeaf(swing: Swing, turn: number): readonly Point[] {
  const steps = Math.ceil(swing.width / SAMPLE);
  const faces = Array.from({ length: steps + 1 }, (_, step) => (swing.width * step) / steps).flatMap((fromHinge) => [0, LEAF_THICKNESS].map((depth) => leafPoint(swing, turn, fromHinge, depth)));
  return [...faces, leafPoint(swing, turn, swing.width - HANDLE_FROM_EDGE, -HANDLE_REACH)];
}

function findWallHit(swing: Swing): number | null {
  const sides = sidesOf(swing.room.outline);
  for (const turn of TURNS) {
    for (const point of pointsOfLeaf(swing, turn)) {
      const isInWall = dot(minus(point, swing.hinge), swing.into) <= SLACK;
      if (isInWall || isInside(point, swing.room.outline)) continue;
      const distances = sides.map((side) => distanceToSide(point, side));
      const nearest = Math.min(...distances.filter((_, index) => index !== swing.side));
      if (nearest > SLACK) return distances.indexOf(nearest);
    }
  }
  return null;
}

function canTouch(a: Swing, b: Swing): boolean {
  if (lengthOf(...minus(a.hinge, b.hinge)) > a.width + b.width + LEAF_THICKNESS * 2) return false;
  return [0, ...TURNS].some((turn) => [0, ...TURNS].some((other) => overlaps(leafOutline(a, turn), leafOutline(b, other))));
}

function suggest(door: Door, fits: (tried: Door) => boolean): string {
  const [hinge, swing] = [door.hinge === 'start' ? 'end' : 'start', door.swing === 'in' ? 'out' : 'in'] as const;
  if (fits({ ...door, hinge })) return `Set "hinge" to "${hinge}".`;
  if (fits({ ...door, swing })) return `Set "swing" to "${swing}".`;
  if (fits({ ...door, hinge, swing })) return `Set "hinge" to "${hinge}" and "swing" to "${swing}".`;
  return 'Change "at" to move the door along its wall, or make it narrower.';
}

export function findDoorClashes(doors: readonly Door[], rooms: readonly Room[]): readonly Problem[] {
  const placed: Swing[] = [];
  return doors.flatMap((door) => {
    const swing = findSwing(door, rooms);
    if (!swing.opens) return [];
    const earlier = [...placed];
    const fits = (tried: Door): boolean => {
      const other = findSwing(tried, rooms);
      return findWallHit(other) === null && !earlier.some((one) => canTouch(one, other));
    };
    placed.push(swing);
    const side = findWallHit(swing);
    if (side !== null) return [{ item: door.id, problem: `The door hits side ${side} of "${swing.room.id}" when it opens.`, fix: suggest(door, fits) }];
    const touched = earlier.find((one) => canTouch(one, swing));
    if (touched) return [{ item: door.id, problem: `The door can hit the door "${touched.id}" when both open.`, fix: suggest(door, fits) }];
    return [];
  });
}
