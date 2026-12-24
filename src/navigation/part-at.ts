import { aimAtJoint } from '../home-builder/joints.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { MovingPart } from '../physics/moving-parts.ts';
import type { World } from '../physics/world.ts';

const NEARLY = 0.06;

export function findPartAt(world: Pick<World, 'parts' | 'findHit'>, from: Vec3, direction: Vec3, farthest: number): MovingPart | null {
  const aimed = world.parts.flatMap((part) => {
    const distance = aimAtJoint(part.place, part.share, from, direction);
    return distance === null || distance > farthest ? [] : [{ part, distance }];
  });
  const nearest = aimed.toSorted((a, b) => a.distance - b.distance)[0];
  if (!nearest) return null;
  const hit = world.findHit(from, direction, nearest.distance);
  const isSeen = !hit || hit.distance > nearest.distance - NEARLY || hit.id === nearest.part.place.placed.item.id;
  return isSeen ? nearest.part : null;
}
