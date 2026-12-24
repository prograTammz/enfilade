import { meet, reachOf, type PlacedJoint, type Reach } from '../home-builder/joints.ts';
import { ease } from '../home-builder/seeded.ts';
import type { Point } from '../scene-contract/home.ts';
import { distanceToSolid } from './solids.ts';

const SECONDS = 0.7;

export interface MovingPart {
  readonly place: PlacedJoint;
  readonly share: number;
  readonly isOpening: boolean;
  readonly isMoving: boolean;
  use(): void;
  shut(): void;
  advance(person: Point, clear: number, tall: number, others: readonly MovingPart[]): boolean;
  readonly reach: Reach;
}

export function createPart(place: PlacedJoint, stepSeconds: number): MovingPart {
  let progress = 0;
  let isOpening = false;
  const step = stepSeconds / SECONDS;
  const next = (): number => (isOpening ? Math.min(progress + step, 1) : Math.max(progress - step, 0));
  const part: MovingPart = {
    place,
    get share() {
      return ease(progress);
    },
    get isOpening() {
      return isOpening;
    },
    get isMoving() {
      return progress !== (isOpening ? 1 : 0);
    },
    use: () => void (isOpening = !isOpening),
    shut() {
      progress = 0;
      isOpening = false;
    },
    get reach() {
      return reachOf(place, ease(progress));
    },
    advance(person, clear, tall, others) {
      const [here, then] = [part.reach, reachOf(place, ease(next()))];
      const awayFrom = (reach: Reach): number => (reach.low >= tall ? Infinity : distanceToSolid(person, { id: place.joint.id, ...reach }));
      if (awayFrom(then) < clear && awayFrom(then) < awayFrom(here)) return false;
      const isInTheWay = others.some((other) => other !== part && other.share > 0 && meet(then, other.reach) && !meet(here, other.reach));
      if (isInTheWay) return false;
      progress = next();
      return true;
    },
  };
  return part;
}
