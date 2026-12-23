import type { PerspectiveCamera } from 'three/webgpu';
import type { Vec3 } from '../room/room.ts';
import { PERSON, STEP_SECONDS, type Walker } from './world.ts';

/** What the person at the controls wants, whatever device they use. */
export interface Intent {
  /** Together these stay within a circle of 1. */
  readonly forward: number;
  readonly right: number;
  /** Radians since the last frame. Positive turns left and looks up. */
  readonly turn: number;
  readonly tilt: number;
  readonly hurry: boolean;
}

export const STILL: Intent = { forward: 0, right: 0, turn: 0, tilt: 0, hurry: false };

const WALK_SPEED = 1.4;
const HURRY_SPEED = 2.8;
/** Share of the way to the wanted speed gained each step, so starting and stopping are soft. */
const EASE = 0.25;
const STEEPEST_TILT = 1.4;
/** After a long pause, carry on from here instead of rushing to catch up. */
const LONGEST_FRAME_SECONDS = 0.1;

export interface Person {
  update(intent: Intent, seconds: number): void;
}

/** Walks in fixed steps, and draws the view in between them so it stays smooth at any frame rate. */
export function createPerson(walker: Walker, camera: PerspectiveCamera, start: { x: number; z: number; facing: number }): Person {
  walker.placeAt(start.x, start.z);
  let { facing } = start;
  let tilt = 0;
  let velocityX = 0;
  let velocityZ = 0;
  let previous: Vec3 = walker.feet;
  let current: Vec3 = previous;
  let unspent = 0;

  return {
    update(intent, seconds) {
      facing += intent.turn;
      tilt = Math.min(Math.max(tilt + intent.tilt, -STEEPEST_TILT), STEEPEST_TILT);

      const speed = intent.hurry ? HURRY_SPEED : WALK_SPEED;
      const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
      const wantedX = (intent.right * cos - intent.forward * sin) * speed;
      const wantedZ = (-intent.right * sin - intent.forward * cos) * speed;
      unspent += Math.min(seconds, LONGEST_FRAME_SECONDS);
      for (; unspent >= STEP_SECONDS; unspent -= STEP_SECONDS) {
        velocityX += (wantedX - velocityX) * EASE;
        velocityZ += (wantedZ - velocityZ) * EASE;
        walker.step(velocityX * STEP_SECONDS, velocityZ * STEP_SECONDS);
        previous = current;
        current = walker.feet;
      }

      const share = unspent / STEP_SECONDS;
      const between = (axis: 0 | 1 | 2): number => previous[axis] + (current[axis] - previous[axis]) * share;
      camera.position.set(between(0), between(1) + PERSON.eyes, between(2));
      camera.rotation.set(tilt, facing, 0, 'YXZ');
    },
  };
}
