import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Solid, Vec3 } from '../room/room.ts';

export const STEP_SECONDS = 1 / 60;
export const PERSON = { radius: 0.25, height: 1.75, eyes: 1.6 } as const;
/** Rapier keeps this gap to every surface, so rounding never leaves the body inside a wall. */
const GAP = 0.01;
const GRAVITY = 9.81;

export interface Walker {
  /** Where the person stands, at floor level. */
  readonly feet: Vec3;
  placeAt(x: number, z: number): void;
  /** Tries to move by this many metres in one step, sliding along anything in the way. */
  step(x: number, z: number): void;
}

/** A person in a world of fixed boxes, moved by Rapier's own character controller. */
export async function createWalker(solids: readonly Solid[]): Promise<Walker> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  for (const { centre, size } of solids) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...centre));
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(PERSON.height / 2 - PERSON.radius, PERSON.radius), body);
  const controller = world.createCharacterController(GAP);
  controller.enableSnapToGround(0.2);
  let fallSpeed = 0;

  return {
    get feet() {
      const { x, y, z } = body.translation();
      return [x, y - PERSON.height / 2, z] as const;
    },
    placeAt(x, z) {
      body.setTranslation({ x, y: PERSON.height / 2 + GAP, z }, true);
      fallSpeed = 0;
      world.step();
    },
    step(x, z) {
      fallSpeed = controller.computedGrounded() ? 0 : fallSpeed + GRAVITY * STEP_SECONDS;
      controller.computeColliderMovement(capsule, { x, y: -fallSpeed * STEP_SECONDS, z });
      const move = controller.computedMovement();
      const from = body.translation();
      body.setNextKinematicTranslation({ x: from.x + move.x, y: from.y + move.y, z: from.z + move.z });
      world.step();
    },
  };
}

/** How far the body reaches into a box, in metres. Worked out here, so Rapier does not grade itself. */
export function contactDepth([x, y, z]: Vec3, { centre, size }: Solid): number {
  // The body is every point within one radius of an upright line.
  const lineBottom = y + PERSON.radius;
  const lineTop = y + PERSON.height - PERSON.radius;
  const fromFaceX = Math.abs(x - centre[0]) - size[0] / 2;
  const fromFaceZ = Math.abs(z - centre[2]) - size[2] / 2;
  const gapX = Math.max(fromFaceX, 0);
  const gapZ = Math.max(fromFaceZ, 0);
  const gapY = Math.max(centre[1] - size[1] / 2 - lineTop, lineBottom - centre[1] - size[1] / 2, 0);
  const gap = Math.sqrt(gapX * gapX + gapY * gapY + gapZ * gapZ);
  if (gap > 0) return Math.max(PERSON.radius - gap, 0);
  return PERSON.radius - Math.max(fromFaceX, fromFaceZ);
}
