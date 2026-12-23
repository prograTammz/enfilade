import type { Vec3 } from '../home-builder/surface.ts';
import type { MovingDoor } from '../physics/doors.ts';
import type { World } from '../physics/world.ts';
import type { View } from '../rendering/draw.ts';
import { leafPoint, LEAF_THICKNESS } from '../scene-contract/doors.ts';
import type { Point } from '../scene-contract/home.ts';

const ARMS_REACH = 1.7;
const NEAREST = 0.35;
const WIDEST_ANGLE = 0.6;
const LOOKING_HEIGHT = 1.2;
const NEARLY = 0.12;

function canSee(world: World, from: Vec3, to: Vec3): boolean {
  const way = to.map((part, axis) => part - from[axis]!);
  const distance = Math.hypot(...way);
  const hit = world.findHit(from, way.map((part) => part / distance) as unknown as Vec3, distance);
  return !hit || hit.distance > distance - NEARLY;
}

export function findDoorAhead(world: World, { position, yaw }: View): MovingDoor | null {
  const forward: Point = [-Math.sin(yaw), -Math.cos(yaw)];
  const reachable = world.doors.flatMap((door) => {
    if (!door.swing.opens) return [];
    const middle = door.swing.width / 2;
    const places = [leafPoint(door.swing, door.turn, middle, LEAF_THICKNESS / 2), leafPoint(door.swing, 0, middle, LEAF_THICKNESS / 2)];
    return places.flatMap(([x, z]) => {
      const way: Point = [x - position[0], z - position[2]];
      const distance = Math.hypot(...way);
      if (distance > ARMS_REACH || distance < NEAREST) return [];
      const isAhead = (way[0] * forward[0] + way[1] * forward[1]) / distance > WIDEST_ANGLE;
      return isAhead && canSee(world, position, [x, LOOKING_HEIGHT, z]) ? [{ door, distance }] : [];
    });
  });
  return reachable.toSorted((a, b) => a.distance - b.distance)[0]?.door ?? null;
}
