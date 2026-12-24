import { findHoles, holesInSide, type Hole } from '../home-builder/openings.ts';
import type { Flat, Frame, Vec3 } from '../home-builder/surface.ts';
import { TRIM, type Casing, type Home, type Opening, type Point, type Room } from '../scene-contract/home.ts';
import { sidesOf, type Side } from '../scene-contract/plan.ts';
import type { MadePart } from './made-shape.ts';
import { softenLine, standIn, sweep, type ProfilePoint, type Stop } from './sweep.ts';

export interface RoomTrim {
  readonly room: string;
  readonly parts: readonly MadePart[];
}

export const SKIRTING = { height: 0.08, thickness: 0.014 };
export const CASING = { width: 0.07, thickness: 0.016 };

const EDGE = 0.004;
const SHORTEST = 0.005;

const boardProfile = (wide: number, thick: number): readonly ProfilePoint[] => softenLine([[wide, 0], [wide, thick], [0, thick]], EDGE);
const casingProfile = (wide: number, thick: number): readonly ProfilePoint[] => softenLine([[wide, 0], [wide, thick], [0, thick], [0, 0]], EDGE);

export const casingOf = (opening: Opening): Required<Casing> | null => {
  if (opening.kind === 'window' || opening.casing === null || (opening.kind === 'passage' && opening.casing === undefined)) return null;
  return { width: CASING.width, material: TRIM, ...opening.casing };
};

const wallFrame = ({ from, along, outward }: Side): Frame => ({ origin: [from[0], 0, from[1]], across: [along[0], 0, along[1]], up: [0, 1, 0], normal: [-outward[0], 0, -outward[1]] });

interface Seen {
  readonly hole: Hole;
  readonly left: number;
  readonly right: number;
  readonly high: number;
  readonly low: number;
}

const seenFrom = (holes: readonly Hole[], room: Room, side: number): readonly Seen[] =>
  holes.flatMap((hole) => holesInSide([hole], room, side).map((rectangle) => ({ hole, ...rectangle })));

function findFreeStretches(length: number, blocked: readonly Flat[]): readonly Flat[] {
  const stretches: Flat[] = [];
  let from = 0;
  for (const [start, end] of blocked.toSorted((a, b) => a[0] - b[0])) {
    if (start - from > SHORTEST) stretches.push([from, start]);
    from = Math.max(from, end);
  }
  if (length - from > SHORTEST) stretches.push([from, length]);
  return stretches;
}

function meetInCorner(before: Side, after: Side): Point {
  const share = 1 + before.outward[0] * after.outward[0] + before.outward[1] * after.outward[1];
  return [-(before.outward[0] + after.outward[0]) / share, -(before.outward[1] + after.outward[1]) / share];
}

function buildSkirting(room: Room, holes: readonly Hole[]): readonly MadePart[] {
  if (room.skirting === null) return [];
  const { height, material } = { height: SKIRTING.height, material: TRIM, ...room.skirting };
  const sides = sidesOf(room.outline);
  const up: Vec3 = [0, 1, 0];
  return sides.flatMap((side, index) => {
    const [before, after] = [sides.at(index - 1)!, sides[(index + 1) % sides.length]!];
    const blocked = seenFrom(holes, room, index).filter(({ low }) => low < height).map(({ hole, left, right }): Flat => {
      const width = casingOf(hole.opening)?.width ?? 0;
      return [left - width, right + width];
    });
    return findFreeStretches(side.length, blocked).map(([from, to]) => {
      const stopAt = (distance: number): Stop => {
        const [outX, outZ] = distance === 0 ? meetInCorner(before, side) : distance === side.length ? meetInCorner(side, after) : [-side.outward[0], -side.outward[1]];
        return { at: [side.from[0] + side.along[0] * distance, 0, side.from[1] + side.along[1] * distance], side: up, out: [outX, 0, outZ] };
      };
      return sweep(material, [stopAt(from), stopAt(to)], boardProfile(height, SKIRTING.thickness));
    });
  });
}

function buildCasings(room: Room, holes: readonly Hole[]): readonly MadePart[] {
  return sidesOf(room.outline).flatMap((side, index) =>
    seenFrom(holes, room, index).flatMap(({ hole, left, right, high }) => {
      const casing = casingOf(hole.opening);
      if (!casing) return [];
      const width = Math.min(casing.width, left, side.length - right, room.height - high);
      if (width < SHORTEST) return [];
      const stops = ([[left, 0, -1, 0], [left, high, -1, 1], [right, high, 1, 1], [right, 0, 1, 0]] as const).map(([x, y, sideX, sideY]): Stop => ({ at: [x, y, 0], side: [sideX, sideY, 0], out: [0, 0, 1] }));
      return [standIn(sweep(casing.material, stops, casingProfile(width, CASING.thickness)), wallFrame(side))];
    }),
  );
}

export function buildTrim(home: Home): readonly RoomTrim[] {
  const holes = findHoles(home);
  return home.rooms.map((room) => ({ room: room.id, parts: [...buildSkirting(room, holes), ...buildCasings(room, holes)] }));
}
