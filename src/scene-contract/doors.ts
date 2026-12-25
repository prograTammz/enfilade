import { OUTER_WALL, type Door, type Point, type Room } from './home.ts';
import { along, findFacing, sidesOf } from './plan.ts';

export const LEAF_THICKNESS = 0.04;
export const LEAF_GAP = 0.004;
export const HANDLE_REACH = 0.055;
export const HANDLE_FROM_EDGE = 0.07;

const SLACK = 0.01;

export interface Swing {
  readonly id: string;
  readonly hinge: Point;
  readonly closed: Point;
  readonly into: Point;
  readonly width: number;
  readonly height: number;
  readonly room: Room;
  readonly beyond: Room | null;
  readonly side: number;
  readonly gap: number;
  readonly opens: boolean;
}

export function findSwing(door: Door, rooms: readonly Room[]): Swing {
  const { id, at, width, height } = door;
  const [name, index] = door.wall;
  const own = rooms.find((room) => room.id === name)!;
  const side = sidesOf(own.outline)[index]!;
  const facing = findFacing(own, index, rooms).find(({ from, to }) => from <= at + SLACK && to >= at + width - SLACK);
  const isInward = door.swing === 'in';
  const atStart = door.hinge === 'start';
  return {
    id,
    hinge: along(side, atStart ? at : at + width, isInward ? 0 : (facing?.gap ?? OUTER_WALL)),
    closed: atStart ? side.along : [-side.along[0], -side.along[1]],
    into: isInward ? [-side.outward[0], -side.outward[1]] : side.outward,
    width,
    height,
    room: isInward || !facing ? own : facing.room,
    beyond: isInward ? (facing?.room ?? null) : facing ? own : null,
    side: isInward || !facing ? index : facing.side,
    gap: door.gap ?? 0,
    opens: facing !== undefined,
  };
}

export interface LeafDirections {
  readonly along: Point;
  readonly deep: Point;
}

export function turnLeaf({ closed, into }: Swing, turn: number): LeafDirections {
  const scale = 1 + turn * turn;
  const [cos, sin] = [(1 - turn * turn) / scale, (2 * turn) / scale];
  return {
    along: [cos * closed[0] + sin * into[0], cos * closed[1] + sin * into[1]],
    deep: [sin * closed[0] - cos * into[0], sin * closed[1] - cos * into[1]],
  };
}

export function leafPoint(swing: Swing, turn: number, fromHinge: number, depth: number): Point {
  const { along: way, deep } = turnLeaf(swing, turn);
  return [swing.hinge[0] + way[0] * fromHinge + deep[0] * depth, swing.hinge[1] + way[1] * fromHinge + deep[1] * depth];
}

export const leafOutline = (swing: Swing, turn: number): readonly Point[] =>
  ([[0, 0], [swing.width, 0], [swing.width, LEAF_THICKNESS], [0, LEAF_THICKNESS]] as const).map(([fromHinge, depth]) => leafPoint(swing, turn, fromHinge, depth));
