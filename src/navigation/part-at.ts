import { aimAtJoint } from '../home-builder/joints.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { MovingPart } from '../physics/moving-parts.ts';
import type { World } from '../physics/world.ts';

const NEARLY = 0.06;

export function findPartAt(world: Pick<World, 'parts' | 'findHit'>, from: Vec3, direction: Vec3, farthest: number): MovingPart | null {
  const aimed = world.parts.flatMap((part) => {
    const places = part.share > 0 ? [part.share, 0] : [0];
    const distances = places.flatMap((share) => aimAtJoint(part.place, share, from, direction) ?? []);
    const distance = Math.min(...distances);
    return distance > farthest ? [] : [{ part, distance }];
  });
  const nearest = aimed.toSorted((a, b) => a.distance - b.distance)[0];
  if (!nearest) return null;
  const hit = world.findHit(from, direction, nearest.distance);
  const isSeen = !hit || hit.distance > nearest.distance - NEARLY || [nearest.part.place.placed.item.id, nearest.part.place.joint.id].includes(hit.id);
  return isSeen ? nearest.part : null;
}
