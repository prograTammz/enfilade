import { OUTER_WALL, PLASTER, type Home, type Opening, type Point, type Room } from '../scene-contract/home.ts';
import { along, dot, findFacing, minus, sidesOf } from '../scene-contract/plan.ts';
import { casingOf } from '../scene-contract/trim.ts';
import { fillAround, type Rectangle, type Surface, type Vec3 } from './surface.ts';
import { lengthOf } from '../scene-contract/length.ts';

const SLACK = 0.01;

export interface Hole {
  readonly opening: Opening;
  readonly room: Room;
  readonly low: number;
  readonly high: number;
  readonly near: readonly [Point, Point];
  readonly far: readonly [Point, Point];
  readonly beyond: { readonly room: Room; readonly side: number; readonly from: number; readonly to: number } | null;
}

export function findHoles({ rooms, openings }: Home): readonly Hole[] {
  return openings.map((opening) => {
    const [name, index] = opening.wall;
    const room = rooms.find(({ id }) => id === name)!;
    const side = sidesOf(room.outline)[index]!;
    const { at, width } = opening;
    const low = opening.kind === 'window' ? opening.sill : 0;
    const shared = { opening, room, low, high: low + opening.height, near: [along(side, at), along(side, at + width)] as const };
    const facing = findFacing(room, index, rooms).find(({ from, to }) => from <= at + SLACK && to >= at + width - SLACK);
    if (!facing) return { ...shared, far: [along(side, at, OUTER_WALL), along(side, at + width, OUTER_WALL)], beyond: null };
    const other = sidesOf(facing.room.outline)[facing.side]!;
    const reach = shared.near.map((point) => dot(minus(point, other.from), other.along)) as [number, number];
    return { ...shared, far: [along(other, reach[0]), along(other, reach[1])], beyond: { room: facing.room, side: facing.side, from: Math.min(...reach), to: Math.max(...reach) } };
  });
}

export function holesInSide(holes: readonly Hole[], room: Room, side: number): readonly Rectangle[] {
  return holes.flatMap(({ opening, room: own, low, high, beyond }) => {
    if (own === room && opening.wall[1] === side) return [{ left: opening.at, right: opening.at + opening.width, low, high }];
    if (beyond?.room === room && beyond.side === side) return [{ left: beyond.from, right: beyond.to, low, high }];
    return [];
  });
}

function buildReveal({ opening, room, low, high, near, far, beyond }: Hole): readonly Surface[] {
  const lift = ([x, z]: Point, y: number): Vec3 => [x, y, z];
  const unit = (from: Point, to: Point): Vec3 => {
    const way = minus(to, from);
    const length = lengthOf(...way);
    return [way[0] / length, 0, way[1] / length];
  };
  const width = unit(near[0], near[1]);
  const back: Vec3 = [-width[0], 0, -width[2]];
  const depth = unit(near[0], far[0]);
  const deep = lengthOf(...minus(far[0], near[0]));
  const wide = lengthOf(...minus(near[1], near[0]));
  const isBehindLeaf = opening.kind === 'door' && opening.swing === 'in';
  const seenFrom = isBehindLeaf && beyond ? beyond.room : room;
  const shared = { part: 'reveal', room: seenFrom.id } as const;
  const flat = { left: 0, right: wide, low: 0, high: deep };
  const upright = { left: 0, right: deep, low: 0, high: high - low };
  const build = (name: string, finish: string, frame: Surface['frame'], shape: Rectangle): Surface => ({ ...shared, id: `${opening.id}/${name}`, finish, frame, corners: fillAround(frame, shape, []) });
  const lining = casingOf(opening)?.material ?? PLASTER;
  return [
    build('bottom', opening.kind === 'window' ? PLASTER : seenFrom.floor, { origin: lift(near[0], low), across: width, up: depth, normal: [0, 1, 0] }, flat),
    build('top', lining, { origin: lift(near[0], high), across: width, up: depth, normal: [0, -1, 0] }, flat),
    build('start', lining, { origin: lift(near[0], low), across: depth, up: [0, 1, 0], normal: width }, upright),
    build('end', lining, { origin: lift(near[1], low), across: depth, up: [0, 1, 0], normal: back }, upright),
  ];
}

export const buildReveals = (holes: readonly Hole[]): readonly Surface[] => holes.flatMap(buildReveal);
