import type { Point } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { wrapAround } from './columns.ts';
import type { PlacedItem } from './items.ts';
import type { Vec3 } from './surface.ts';

export interface Joint {
  readonly id: string;
  readonly low: Vec3;
  readonly high: Vec3;
  readonly slide?: Vec3;
  readonly hinge?: { readonly at: Vec3; readonly axis: 'up' | 'across'; readonly degrees: number };
  readonly stretch?: { readonly at: Vec3; readonly by: Vec3 };
}

export interface PlacedJoint {
  readonly joint: Joint;
  readonly placed: Pick<PlacedItem, 'item' | 'low' | 'way'>;
}

export interface Motion {
  readonly rows: readonly [Vec3, Vec3, Vec3];
  readonly shift: Vec3;
}

export interface Reach {
  readonly outline: readonly Point[];
  readonly low: number;
  readonly high: number;
}

const STRAIGHT: Motion['rows'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const TOUCHING = 0.004;
const AIM = 0.004;

const times = ([a, b, c]: Vec3, [x, y, z]: Vec3): number => a * x + b * y + c * z;

export function moveJoint({ slide, hinge, stretch }: Joint, share: number): Motion {
  if (stretch) {
    const [x, y, z] = stretch.by.map((by) => 1 + (by - 1) * share) as unknown as Vec3;
    return { rows: [[x, 0, 0], [0, y, 0], [0, 0, z]], shift: [x, y, z].map((by, axis) => stretch.at[axis]! * (1 - by)) as unknown as Vec3 };
  }
  if (!hinge) return { rows: STRAIGHT, shift: (slide ?? [0, 0, 0]).map((way) => way * share) as unknown as Vec3 };
  const [cos, sin] = wayOf(hinge.degrees * share);
  const rows: Motion['rows'] = hinge.axis === 'up' ? [[cos, 0, sin], [0, 1, 0], [-sin, 0, cos]] : [[1, 0, 0], [0, cos, -sin], [0, sin, cos]];
  return { rows, shift: rows.map((row, axis) => hinge.at[axis]! - times(row, hinge.at)) as unknown as Vec3 };
}

const follow = ({ rows, shift }: Motion, point: Vec3): Vec3 => rows.map((row, axis) => times(row, point) + shift[axis]!) as unknown as Vec3;

const back = ({ rows }: Motion, point: Vec3): Vec3 => {
  const even = rows.map((row, axis) => point[axis]! / times(row, row));
  return [0, 1, 2].map((axis) => rows.reduce((sum, row, from) => sum + row[axis]! * even[from]!, 0)) as unknown as Vec3;
};

export function cornersOf({ joint, placed: { item: { at }, low, way: [cos, sin] } }: PlacedJoint, share: number): readonly Vec3[] {
  const motion = moveJoint(joint, share);
  return Array.from({ length: 8 }, (_, corner): Vec3 => {
    const [x, y, z] = follow(motion, [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? joint.high : joint.low)[axis]!) as unknown as Vec3);
    return [at[0] + cos * x - sin * z, low + y, at[1] + sin * x + cos * z];
  });
}

export function reachOf(place: PlacedJoint, share: number): Reach {
  const corners = cornersOf(place, share);
  const heights = corners.map(([, y]) => y);
  return { outline: wrapAround(corners.map(([x, , z]): Point => [x, z])), low: Math.min(...heights), high: Math.max(...heights) };
}

const spread = (outline: readonly Point[], [x, z]: Point): readonly [number, number] => {
  const along = outline.map((point) => point[0] * x + point[1] * z);
  return [Math.min(...along), Math.max(...along)];
};

export function meet(a: Reach, b: Reach): boolean {
  if (Math.min(a.high, b.high) - Math.max(a.low, b.low) <= TOUCHING) return false;
  return [a.outline, b.outline].every((outline) => outline.every(([x, z], index) => {
    const [nextX, nextZ] = outline[(index + 1) % outline.length]!;
    const length = Math.sqrt((nextX - x) * (nextX - x) + (nextZ - z) * (nextZ - z)) || 1;
    const across: Point = [(z - nextZ) / length, (nextX - x) / length];
    const [[lowA, highA], [lowB, highB]] = [spread(a.outline, across), spread(b.outline, across)];
    return Math.min(highA, highB) - Math.max(lowA, lowB) > TOUCHING;
  }));
}

export function aimAtJoint({ joint, placed: { item: { at }, low, way: [cos, sin] } }: PlacedJoint, share: number, from: Vec3, direction: Vec3): number | null {
  const motion = moveJoint(joint, share);
  const turnBack = ([x, y, z]: Vec3): Vec3 => [cos * x + sin * z, y, cos * z - sin * x];
  const start = back(motion, turnBack([from[0] - at[0], from[1] - low, from[2] - at[1]]).map((part, axis) => part - motion.shift[axis]!) as unknown as Vec3);
  const way = back(motion, turnBack(direction));
  let [near, far] = [0, Infinity];
  for (const axis of [0, 1, 2] as const) {
    const [low, high] = [joint.low[axis] - AIM, joint.high[axis] + AIM];
    const ends = [low, high].map((end) => (end - start[axis]) / way[axis]).toSorted((a, b) => a - b);
    if (way[axis] === 0 && (start[axis] < low || start[axis] > high)) return null;
    if (way[axis] !== 0) [near, far] = [Math.max(near, ends[0]!), Math.min(far, ends[1]!)];
  }
  return near <= far ? near : null;
}

export function placeJoints(placed: readonly PlacedItem[], made: ReadonlyMap<string, readonly { readonly joint?: Joint }[]>): readonly PlacedJoint[] {
  return placed.flatMap((one) => [...new Map((made.get(one.item.id) ?? []).flatMap(({ joint }) => (joint ? [[joint.id, { joint, placed: one }] as const] : []))).values()]);
}
