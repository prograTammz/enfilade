import type { Home } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import { findHoles, holesInSide } from './openings.ts';
import { fillAround, type Frame, type Vec3 } from './surface.ts';

const INSIDE_WALL = 0.02;

export function buildWallSheets(home: Home): readonly Vec3[] {
  const holes = findHoles(home);
  return home.rooms.flatMap((room) => sidesOf(room.outline).flatMap(({ from, along, outward, length }, index) => {
    const frame: Frame = { origin: [from[0] + outward[0] * INSIDE_WALL, 0, from[1] + outward[1] * INSIDE_WALL], across: [along[0], 0, along[1]], up: [0, 1, 0], normal: [-outward[0], 0, -outward[1]] };
    return fillAround(frame, { left: 0, right: length, low: 0, high: room.height }, holesInSide(holes, room, index));
  }));
}
