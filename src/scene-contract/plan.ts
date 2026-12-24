import { THICKEST_WALL, type Point, type Room } from './home.ts';
import { lengthOf } from './length.ts';

const PARALLEL = 0.02;
const TOUCHING = 1e-6;

export interface Side {
  readonly from: Point;
  readonly along: Point;
  readonly outward: Point;
  readonly length: number;
}

export const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1];
const cross = (a: Point, b: Point): number => a[0] * b[1] - a[1] * b[0];
const moveAlong = (from: Point, direction: Point, distance: number): Point => [from[0] + direction[0] * distance, from[1] + direction[1] * distance];

export const along = ({ from, along: way, outward }: Side, distance: number, out = 0): Point => moveAlong(moveAlong(from, way, distance), outward, out);

export function signedArea(outline: readonly Point[]): number {
  return outline.reduce((sum, corner, index) => sum + cross(corner, outline[(index + 1) % outline.length]!), 0) / 2;
}

export function sidesOf(outline: readonly Point[]): readonly Side[] {
  const turn = Math.sign(signedArea(outline)) || 1;
  return outline.map((from, index) => {
    const way = minus(outline[(index + 1) % outline.length]!, from);
    const length = lengthOf(...way);
    const along: Point = length > 0 ? [way[0] / length, way[1] / length] : [1, 0];
    return { from, along, outward: [along[1] * turn, -along[0] * turn], length };
  });
}

export function distanceToSide(point: Point, side: Side): number {
  const reach = Math.min(Math.max(dot(minus(point, side.from), side.along), 0), side.length);
  return lengthOf(...minus(point, moveAlong(side.from, side.along, reach)));
}

export function isInside(point: Point, outline: readonly Point[]): boolean {
  if (sidesOf(outline).some((side) => distanceToSide(point, side) <= TOUCHING)) return false;
  return outline.reduce((inside, a, index) => {
    const b = outline[(index + 1) % outline.length]!;
    const crosses = a[1] > point[1] !== b[1] > point[1] && point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
    return crosses ? !inside : inside;
  }, false);
}

export function meetingPoints(side: Side, other: Side): readonly number[] {
  const turn = cross(side.along, other.along);
  const gap = minus(other.from, side.from);
  if (Math.abs(turn) < TOUCHING) return [dot(gap, side.along), dot(gap, side.along) + other.length * dot(other.along, side.along)];
  const onOther = cross(gap, side.along) / turn;
  return onOther < -TOUCHING || onOther > other.length + TOUCHING ? [] : [cross(gap, other.along) / turn];
}

function entersInside(outline: readonly Point[], other: readonly Point[]): boolean {
  const others = sidesOf(other);
  return sidesOf(outline).some((side) => {
    const stops = [0, side.length, ...others.flatMap((against) => meetingPoints(side, against))].filter((stop) => stop >= 0 && stop <= side.length).toSorted((a, b) => a - b);
    return stops.slice(1).some((stop, index) => stop - stops[index]! > TOUCHING && isInside(moveAlong(side.from, side.along, (stop + stops[index]!) / 2), other));
  });
}

function isSameShape(a: readonly Point[], b: readonly Point[]): boolean {
  return a.every((corner) => sidesOf(b).some((side) => distanceToSide(corner, side) <= TOUCHING)) && Math.abs(Math.abs(signedArea(a)) - Math.abs(signedArea(b))) <= TOUCHING;
}

export const overlaps = (a: readonly Point[], b: readonly Point[]): boolean => entersInside(a, b) || entersInside(b, a) || isSameShape(a, b);

export function distanceBetween(a: readonly Point[], b: readonly Point[]): number {
  const oneWay = (corners: readonly Point[], outline: readonly Point[]): number => Math.min(...corners.flatMap((corner) => sidesOf(outline).map((side) => distanceToSide(corner, side))));
  return Math.min(oneWay(a, b), oneWay(b, a));
}

export function crossesItself(outline: readonly Point[]): boolean {
  const sides = sidesOf(outline);
  return sides.some((side, index) =>
    sides.some((other, otherIndex) => {
      const apart = Math.abs(index - otherIndex);
      if (apart <= 1 || apart === sides.length - 1) return false;
      return meetingPoints(side, other).some((stop) => {
        const place = moveAlong(side.from, side.along, stop);
        return stop >= -TOUCHING && stop <= side.length + TOUCHING && distanceToSide(place, other) <= TOUCHING;
      });
    }),
  );
}

export interface Facing {
  readonly room: Room;
  readonly side: number;
  readonly from: number;
  readonly to: number;
  readonly gap: number;
}

export function findFacing(room: Room, sideIndex: number, rooms: readonly Room[]): readonly Facing[] {
  const side = sidesOf(room.outline)[sideIndex]!;
  return rooms
    .filter((other) => other !== room)
    .flatMap((other) =>
      sidesOf(other.outline).flatMap((opposite, index) => {
        const start = minus(opposite.from, side.from);
        const gap = dot(start, side.outward);
        const facesBack = dot(opposite.outward, side.outward) < 0 && Math.abs(cross(opposite.along, side.along)) < PARALLEL;
        if (!facesBack || gap <= 0 || gap > THICKEST_WALL) return [];
        const ends = [dot(start, side.along), dot(start, side.along) + opposite.length * dot(opposite.along, side.along)] as const;
        return [{ room: other, side: index, from: Math.min(...ends), to: Math.max(...ends), gap }];
      }),
    );
}
