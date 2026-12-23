import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Solid } from './solids.ts';

export const STEP_SECONDS = 1 / 60;
export const BODY = { radius: 0.25, height: 1.75, eyes: 1.6 } as const;

const GAP = 0.01;
const GRAVITY = 9.81;

export interface Body {
  readonly feet: Vec3;
  placeAt(x: number, z: number): void;
  step(x: number, z: number): void;
}

export interface World {
  readonly body: Body;
}

function turnTo([x, z]: Solid['along']): { x: number; y: number; z: number; w: number } {
  const w = Math.sqrt(Math.max((1 + x) / 2, 0));
  return { x: 0, y: w > 1e-6 ? -z / (2 * w) : 1, z: 0, w };
}

export async function createWorld(solids: readonly Solid[]): Promise<World> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  for (const { centre, half, along } of solids) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(...centre).setRotation(turnTo(along)));
  }
  const rigid = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(BODY.height / 2 - BODY.radius, BODY.radius), rigid);
  const controller = world.createCharacterController(GAP);
  controller.enableSnapToGround(0.2);
  let fallSpeed = 0;

  return {
    body: {
      get feet(): Vec3 {
        const { x, y, z } = rigid.translation();
        return [x, y - BODY.height / 2, z];
      },
      placeAt(x, z) {
        rigid.setTranslation({ x, y: BODY.height / 2 + GAP, z }, true);
        fallSpeed = 0;
        world.step();
      },
      step(x, z) {
        fallSpeed = controller.computedGrounded() ? 0 : fallSpeed + GRAVITY * STEP_SECONDS;
        controller.computeColliderMovement(capsule, { x, y: -fallSpeed * STEP_SECONDS, z });
        const move = controller.computedMovement();
        const from = rigid.translation();
        rigid.setNextKinematicTranslation({ x: from.x + move.x, y: from.y + move.y, z: from.z + move.z });
        world.step();
      },
    },
  };
}
