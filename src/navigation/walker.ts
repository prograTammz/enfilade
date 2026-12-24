import type { Intent } from '../controls/intent.ts';
import type { Hole } from '../home-builder/openings.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { BODY, STEP_SECONDS, type World } from '../physics/world.ts';
import type { View } from '../rendering/draw.ts';
import type { Home, Point } from '../scene-contract/home.ts';
import { minus } from '../scene-contract/plan.ts';

export const WALK_SPEED = 1.4;
const HURRY_SPEED = 2.8;
const EASE = 0.25;
const SLOWEST_WALK = 0.01;
const STEEPEST_TILT = 1.3;
const LONGEST_FRAME_SECONDS = 0.1;
const STEP_INSIDE = 0.9;

export interface Start {
  readonly place: Point;
  readonly yaw: number;
  readonly pitch?: number;
}

export interface Walker {
  readonly view: View;
  readonly doorTurns: readonly number[];
  readonly partShares: readonly number[];
  update(intent: Intent, seconds: number): View;
}

export function chooseStart({ rooms }: Home, holes: readonly Hole[]): Start {
  const entrance = holes.find(({ opening, beyond }) => opening.kind !== 'window' && !beyond);
  if (entrance) {
    const { near, far } = entrance;
    const inward = minus(near[0], far[0]);
    const length = Math.hypot(...inward);
    const middle = [0, 1].map((axis) => (near[0][axis]! + near[1][axis]!) / 2 + (inward[axis]! / length) * STEP_INSIDE);
    return { place: middle as unknown as Point, yaw: Math.atan2(-inward[0], -inward[1]) };
  }
  const { outline } = rooms[0]!;
  return { place: [0, 1].map((axis) => outline.reduce((sum, corner) => sum + corner[axis]!, 0) / outline.length) as unknown as Point, yaw: 0 };
}

export function createWalker({ body, doors, parts }: Pick<World, 'body' | 'doors' | 'parts'>, { place, yaw: firstYaw, pitch: firstPitch = 0 }: Start): Walker {
  body.placeAt(...place);
  let yaw = firstYaw;
  let pitch = firstPitch;
  let velocity: Point = [0, 0];
  let previous: Vec3 = body.feet;
  let current: Vec3 = previous;
  const readTurns = (): readonly number[] => doors.map(({ turn }) => turn);
  let previousTurns = readTurns();
  let currentTurns = previousTurns;
  const readShares = (): readonly number[] => parts.map(({ share }) => share);
  let previousShares = readShares();
  let currentShares = previousShares;
  let unspent = 0;

  const look = (): View => {
    const share = unspent / STEP_SECONDS;
    const between = (axis: 0 | 1 | 2): number => previous[axis] + (current[axis] - previous[axis]) * share;
    return { position: [between(0), between(1) + BODY.eyes, between(2)], yaw, pitch };
  };

  return {
    get view() {
      return look();
    },
    get doorTurns() {
      const share = unspent / STEP_SECONDS;
      return currentTurns.map((turn, index) => previousTurns[index]! + (turn - previousTurns[index]!) * share);
    },
    get partShares() {
      const share = unspent / STEP_SECONDS;
      return currentShares.map((now, index) => previousShares[index]! + (now - previousShares[index]!) * share);
    },
    update(intent, seconds) {
      yaw += intent.turn;
      pitch = Math.min(Math.max(pitch + intent.tilt, -STEEPEST_TILT), STEEPEST_TILT);
      const speed = intent.hurry ? HURRY_SPEED : WALK_SPEED;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const wanted: Point = [(intent.right * cos - intent.forward * sin) * speed, (-intent.right * sin - intent.forward * cos) * speed];
      unspent += Math.min(seconds, LONGEST_FRAME_SECONDS);
      for (; unspent >= STEP_SECONDS; unspent -= STEP_SECONDS) {
        velocity = [velocity[0] + (wanted[0] - velocity[0]) * EASE, velocity[1] + (wanted[1] - velocity[1]) * EASE];
        if (Math.hypot(velocity[0] - wanted[0], velocity[1] - wanted[1]) < SLOWEST_WALK) velocity = wanted;
        body.step(velocity[0] * STEP_SECONDS, velocity[1] * STEP_SECONDS);
        previous = current;
        current = body.feet;
        previousTurns = currentTurns;
        currentTurns = readTurns();
        previousShares = currentShares;
        currentShares = readShares();
      }
      return look();
    },
  };
}
