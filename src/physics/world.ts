import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { cornersOf, type PlacedJoint } from '../home-builder/joints.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Swing } from '../scene-contract/doors.ts';
import type { Point } from '../scene-contract/home.ts';
import { buildLeaf, createDoor, type MovingDoor } from './doors.ts';
import { createPart, type MovingPart } from './moving-parts.ts';
import { distanceToSolid, type Block, type Obstacle, type Solid } from './solids.ts';

export const STEP_SECONDS = 1 / 60;
export const BODY = { radius: 0.25, height: 1.75, eyes: 1.6 } as const;

export const reachesBody = (solid: Obstacle): boolean => solid.id !== 'ground' && ('outline' in solid ? solid.low : solid.centre[1] - solid.half[1]) < BODY.height;

const GAP = 0.01;
const GRAVITY = 9.81;
const STEP_BACK_SPEED = 1.8;
const STEP_BACK_EASE = 0.2;
const CLEAR_OF_LEAF = BODY.radius + GAP * 0.9;

export interface Body {
  readonly feet: Vec3;
  placeAt(x: number, z: number): void;
  step(x: number, z: number): void;
}

export interface Hit {
  readonly id: string;
  readonly distance: number;
}

export interface World {
  readonly body: Body;
  readonly doors: readonly MovingDoor[];
  readonly parts: readonly MovingPart[];
  findHit(from: Vec3, direction: Vec3, reach: number): Hit | null;
}

function turnTo([x, z]: Point): { x: number; y: number; z: number; w: number } {
  const w = Math.sqrt(Math.max((1 + x) / 2, 0));
  return { x: 0, y: w > 1e-6 ? -z / (2 * w) : 1, z: 0, w };
}

export async function createWorld(solids: readonly Obstacle[], swings: readonly Swing[] = [], joints: readonly PlacedJoint[] = []): Promise<World> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  const names = new Map<number, string>();
  const addBox = ({ id, centre, half, along }: Solid): RAPIER.Collider => {
    const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(...centre).setRotation(turnTo(along)));
    names.set(collider.handle, id);
    return collider;
  };
  const addBlock = ({ id, outline, low, high }: Block): void => {
    const collider = world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(outline.flatMap(([x, z]) => [x, low, z, x, high, z])))!);
    names.set(collider.handle, id);
  };
  for (const solid of solids) {
    if ('outline' in solid) addBlock(solid);
    else addBox(solid);
  }
  const doors = swings.map((swing) => createDoor(swing, STEP_SECONDS));
  const leaves = swings.map((swing) => addBox(buildLeaf(swing, 0)));
  const parts = joints.map((joint) => createPart(joint, STEP_SECONDS));
  const hullOf = ({ place, share }: MovingPart): Float32Array => new Float32Array(cornersOf(place, share).flat());
  const hulls = parts.map((part) => {
    const collider = world.createCollider(RAPIER.ColliderDesc.convexHull(hullOf(part))!);
    collider.setEnabled(false);
    names.set(collider.handle, part.place.joint.id);
    return collider;
  });
  const movePart = (part: MovingPart, index: number): void => {
    hulls[index]!.setShape(new RAPIER.ConvexPolyhedron(hullOf(part), null));
    hulls[index]!.setEnabled(part.share > 0);
  };

  const rigid = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(BODY.height / 2 - BODY.radius, BODY.radius), rigid);
  const controller = world.createCharacterController(GAP);
  controller.enableSnapToGround(0.2);
  let fallSpeed = 0;
  let backSpeed = 0;

  const moveLeaf = (index: number): void => {
    const { centre, along } = buildLeaf(swings[index]!, doors[index]!.turn);
    leaves[index]!.setTranslation({ x: centre[0], y: centre[1], z: centre[2] });
    leaves[index]!.setRotation(turnTo(along));
  };

  const makeWay = (walk: Point): Point => {
    const { x, z } = rigid.translation();
    const pushing = doors.find((door) => door.isOpening && door.isMoving && distanceToSolid([x + walk[0], z + walk[1]], door.nextLeaf) < CLEAR_OF_LEAF);
    if (!pushing) {
      backSpeed = 0;
      return walk;
    }
    backSpeed += (STEP_BACK_SPEED - backSpeed) * STEP_BACK_EASE;
    const [hingeX, hingeZ] = pushing.swing.hinge;
    const [awayX, awayZ] = [x - hingeX, z - hingeZ];
    const distance = Math.sqrt(awayX * awayX + awayZ * awayZ);
    const stride = (backSpeed * STEP_SECONDS) / distance;
    return [awayX * stride, awayZ * stride];
  };

  return {
    doors,
    parts,
    findHit(from, direction, reach) {
      const ray = new RAPIER.Ray({ x: from[0], y: from[1], z: from[2] }, { x: direction[0], y: direction[1], z: direction[2] });
      const hit = world.castRay(ray, reach, true, undefined, undefined, capsule);
      return hit && { id: names.get(hit.collider.handle)!, distance: hit.timeOfImpact };
    },
    body: {
      get feet(): Vec3 {
        const { x, y, z } = rigid.translation();
        return [x, y - BODY.height / 2, z];
      },
      placeAt(x, z) {
        rigid.setTranslation({ x, y: BODY.height / 2 + GAP, z }, true);
        fallSpeed = 0;
        doors.forEach((door, index) => {
          door.shut();
          moveLeaf(index);
        });
        parts.forEach((part, index) => {
          part.shut();
          movePart(part, index);
        });
        world.step();
      },
      step(x, z) {
        const walk = makeWay([x, z]);
        fallSpeed = controller.computedGrounded() ? 0 : fallSpeed + GRAVITY * STEP_SECONDS;
        controller.computeColliderMovement(capsule, { x: walk[0], y: -fallSpeed * STEP_SECONDS, z: walk[1] });
        const move = controller.computedMovement();
        const from = rigid.translation();
        const to = { x: from.x + move.x, y: from.y + move.y, z: from.z + move.z };
        rigid.setNextKinematicTranslation(to);
        doors.forEach((door, index) => {
          if (!door.isMoving || distanceToSolid([to.x, to.z], door.nextLeaf) < CLEAR_OF_LEAF) return;
          door.advance();
          moveLeaf(index);
        });
        parts.forEach((part, index) => {
          if (part.isMoving && part.advance([to.x, to.z], CLEAR_OF_LEAF, BODY.height, parts)) movePart(part, index);
        });
        world.step();
      },
    },
  };
}
