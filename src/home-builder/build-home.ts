import { findSwing, type Swing } from '../scene-contract/doors.ts';
import { buildLeaf, type Leaf } from './doors.ts';
import { PLASTER, type Home, type Room } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import { buildReveals, findHoles, holesInSide, type Hole } from './openings.ts';
import { buildOutside } from './outside.ts';
import { fillAround, fillOutline, joinSeams, type Frame, type Surface } from './surface.ts';

export interface Building {
  readonly surfaces: readonly Surface[];
  readonly holes: readonly Hole[];
  readonly swings: readonly Swing[];
  readonly leaves: readonly Leaf[];
}

function buildRoom(room: Room, holes: readonly Hole[]): readonly Surface[] {
  const { id, outline, height, floor, walls: wallFinish = PLASTER, ceiling = PLASTER } = room;
  const level = (y: number, normal: 1 | -1): Frame => ({ origin: [0, y, 0], across: [1, 0, 0], up: [0, 0, 1], normal: [0, normal, 0] });
  const walls = sidesOf(outline).map(({ from, along, outward, length }, side): Surface => {
    const frame: Frame = { origin: [from[0], 0, from[1]], across: [along[0], 0, along[1]], up: [0, 1, 0], normal: [-outward[0], 0, -outward[1]] };
    return { id: `${id}/wall-${side}`, part: 'wall', room: id, finish: wallFinish, frame, corners: fillAround(frame, { left: 0, right: length, low: 0, high: height }, holesInSide(holes, room, side)) };
  });
  return [
    { id: `${id}/floor`, part: 'floor', room: id, finish: floor, frame: level(0, 1), corners: fillOutline(level(0, 1), outline) },
    { id: `${id}/ceiling`, part: 'ceiling', room: id, finish: ceiling, frame: level(height, -1), corners: fillOutline(level(height, -1), outline) },
    ...walls,
  ];
}

export function buildHome(home: Home): Building {
  const holes = findHoles(home);
  const surfaces = [...home.rooms.flatMap((room) => buildRoom(room, holes)), ...buildReveals(holes), ...buildOutside(home.rooms, holes)];
  const swings = home.openings.filter((opening) => opening.kind === 'door').map((door) => findSwing(door, home.rooms));
  return { surfaces: joinSeams(surfaces), holes, swings, leaves: swings.map(buildLeaf) };
}
