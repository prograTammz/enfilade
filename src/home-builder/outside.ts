import { OUTER_WALL, type Point, type Room } from '../scene-contract/home.ts';
import { along, distanceToSide, dot, isInside, meetingPoints, minus, sidesOf, type Side } from '../scene-contract/plan.ts';
import type { Hole } from './openings.ts';
import { fillAround, type Surface } from './surface.ts';

export const ROOF = 0.3;
const TINY = 1e-5;
const SHARPEST = 0.1;

interface Shell {
  readonly room: Room;
  readonly outline: readonly Point[];
  readonly sides: readonly Side[];
  readonly top: number;
}

export function growOutline(outline: readonly Point[], distance: number): readonly Point[] {
  const sides = sidesOf(outline);
  return sides.map((side, index) => {
    const before = sides.at(index - 1)!.outward;
    const reach = distance / Math.max(1 + dot(before, side.outward), SHARPEST);
    return [side.from[0] + (before[0] + side.outward[0]) * reach, side.from[1] + (before[1] + side.outward[1]) * reach];
  });
}

function covers(shell: Shell, point: Point, outward: Point, isEarlier: boolean): boolean {
  const touching = shell.sides.find((side) => distanceToSide(point, side) < TINY);
  if (touching) return isEarlier || dot(touching.outward, outward) < 0;
  return isInside(point, shell.outline);
}

export function buildOutside(rooms: readonly Room[], holes: readonly Hole[]): readonly Surface[] {
  const shells = rooms.map((room): Shell => {
    const outline = growOutline(room.outline, OUTER_WALL);
    return { room, outline, sides: sidesOf(outline), top: room.height + ROOF };
  });
  return shells.flatMap((shell, index) =>
    shell.sides.flatMap((side, sideIndex) => {
      const others = shells.filter((other) => other !== shell);
      const stops = [0, side.length, ...others.flatMap((other) => other.sides.flatMap((against) => meetingPoints(side, against)))]
        .filter((stop) => stop >= 0 && stop <= side.length)
        .toSorted((a, b) => a - b);
      const openings = holes
        .filter(({ room, opening, beyond }) => room === shell.room && opening.wall[1] === sideIndex && !beyond)
        .map(({ far, low, high }) => ({ left: dot(minus(far[0], side.from), side.along), right: dot(minus(far[1], side.from), side.along), low, high }));
      const frame = { origin: [side.from[0], 0, side.from[1]], across: [side.along[0], 0, side.along[1]], up: [0, 1, 0], normal: [side.outward[0], 0, side.outward[1]] } as const;
      return stops.slice(1).flatMap((right, piece): readonly Surface[] => {
        const left = stops[piece]!;
        if (right - left < TINY) return [];
        const middle = along(side, (left + right) / 2);
        const low = Math.max(0, ...shells.filter((other, otherIndex) => other !== shell && covers(other, middle, side.outward, otherIndex < index)).map(({ top }) => top));
        if (low >= shell.top - TINY) return [];
        return [{ id: `${shell.room.id}/outside-${sideIndex}-${piece}`, part: 'outside', room: shell.room.id, finish: 'plaster', frame, corners: fillAround(frame, { left, right, low, high: shell.top }, openings) }];
      });
    }),
  );
}
