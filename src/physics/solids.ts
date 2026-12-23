import { holesInSide, type Hole } from '../home-builder/openings.ts';
import type { Rectangle, Vec3 } from '../home-builder/surface.ts';
import { OUTER_WALL, type Home, type Point, type Room } from '../scene-contract/home.ts';
import { along, distanceToSide, dot, findFacing, isInside, minus, sidesOf } from '../scene-contract/plan.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import { findWalkPieces, type Piece } from '../home-builder/walk-shape.ts';

export interface Solid {
  readonly id: string;
  readonly centre: Vec3;
  readonly half: Vec3;
  readonly along: Point;
}

export interface Block extends Piece {
  readonly id: string;
}

export type Obstacle = Solid | Block;

const TINY = 1e-5;
const GROUND = 0.2;
const GLASS = 0.04;

function buildWalls(room: Room, home: Home, holes: readonly Hole[]): readonly Solid[] {
  return sidesOf(room.outline).flatMap((side, index) => {
    const openings = holesInSide(holes, room, index);
    const facing = findFacing(room, index, home.rooms).filter(({ from, to }) => to > TINY && from < side.length - TINY);
    const stops = (values: readonly number[], most: number): readonly number[] =>
      [...new Set([0, ...values.filter((value) => value > TINY && value < most - TINY), most])].toSorted((a, b) => a - b).filter((stop, place, all) => place === 0 || stop - all[place - 1]! > TINY);
    const columns = stops([...openings.flatMap(({ left, right }) => [left, right]), ...facing.flatMap(({ from, to }) => [from, to])], side.length);
    const rows = stops(openings.flatMap(({ low, high }) => [low, high]), room.height);
    return columns.slice(1).flatMap((right, column) => {
      const left = columns[column]!;
      const middle = (left + right) / 2;
      const thickness = facing.find(({ from, to }) => middle > from && middle < to)?.gap ?? OUTER_WALL;
      const isOpen = (y: number): boolean => openings.some((hole: Rectangle) => middle > hole.left && middle < hole.right && y > hole.low && y < hole.high);
      const [x, z] = along(side, middle, thickness / 2);
      const pieces: Solid[] = [];
      for (const [row, high] of rows.slice(1).entries()) {
        const low = rows[row]!;
        if (isOpen((low + high) / 2)) continue;
        pieces.push({ id: `${room.id}/wall-${index}`, centre: [x, (low + high) / 2, z], half: [(right - left) / 2, (high - low) / 2, thickness / 2], along: side.along });
      }
      return pieces;
    });
  });
}

function buildBarrier({ opening, near, far, low, high, beyond }: Hole): readonly Solid[] {
  if (opening.kind === 'door' || (beyond && opening.kind === 'passage')) return [];
  const way = minus(near[1], near[0]);
  const [x, z] = [0, 1].map((axis) => (near[0][axis]! + near[1][axis]! + far[0][axis]! + far[1][axis]!) / 4) as [number, number];
  return [{ id: opening.id, centre: [x, (low + high) / 2, z], half: [opening.width / 2, (high - low) / 2, GLASS / 2], along: [way[0] / opening.width, way[1] / opening.width] }];
}

function buildGround({ rooms }: Home): Solid {
  const corners = rooms.flatMap(({ outline }) => outline);
  const [left, back] = [0, 1].map((axis) => Math.min(...corners.map((corner) => corner[axis]!)) - 1) as [number, number];
  const [right, front] = [0, 1].map((axis) => Math.max(...corners.map((corner) => corner[axis]!)) + 1) as [number, number];
  return { id: 'ground', centre: [(left + right) / 2, -GROUND / 2, (back + front) / 2], half: [(right - left) / 2, GROUND / 2, (front - back) / 2], along: [1, 0] };
}

export function buildSolids(home: Home, holes: readonly Hole[]): readonly Solid[] {
  return [buildGround(home), ...home.rooms.flatMap((room) => buildWalls(room, home, holes)), ...holes.flatMap(buildBarrier)];
}

export function buildItemBlocks({ item: { id, at }, columns, way, low: floor }: PlacedItem): readonly Block[] {
  return findWalkPieces(columns, floor).map(({ outline, low, high }) => ({
    id,
    outline: outline.map(([x, z]): Point => [at[0] + way[0] * x - way[1] * z, at[1] + way[1] * x + way[0] * z]),
    low: low + floor,
    high: high + floor,
  }));
}

export function distanceToSolid(point: Point, solid: Obstacle): number {
  if ('outline' in solid) {
    const nearest = Math.min(...sidesOf(solid.outline).map((side) => distanceToSide(point, side)));
    return isInside(point, solid.outline) ? -nearest : nearest;
  }
  const [x, z] = point;
  const { centre, half, along: way } = solid;
  const from: Point = [x - centre[0], z - centre[2]];
  const across = Math.abs(dot(from, way)) - half[0];
  const deep = Math.abs(dot(from, [-way[1], way[0]])) - half[2];
  const outside = Math.sqrt(Math.max(across, 0) ** 2 + Math.max(deep, 0) ** 2);
  return outside > 0 ? outside : Math.max(across, deep);
}
