import type { Point } from '../scene-contract/home.ts';
import { minus } from '../scene-contract/plan.ts';
import { fade, type Controls } from './intent.ts';

export const STICK_REACH = 52;
const RESTING_REACH = 6;
const WALKING_SIDE = 0.45;
const RADIANS_PER_PIXEL = 0.0045;
const SPEED_MEMORY_SECONDS = 0.05;
const GLIDE_SECONDS = 0.16;
const SLOWEST_GLIDE = 0.03;

export interface Stick {
  readonly centre: Point;
  readonly thumb: Point;
}

export interface TouchControls extends Controls {
  readonly stick: Stick | null;
  touch(finger: number, place: Point, pageWidth: number): void;
  move(finger: number, place: Point): void;
  lift(finger: number): void;
}

export function createTouchControls(): TouchControls {
  let walking: { readonly finger: number; readonly stick: Stick; readonly hasMoved: boolean } | null = null;
  let looking: { finger: number; place: Point } | null = null;
  let waiting: Point = [0, 0];
  let speed: Point = [0, 0];

  const letGo = (): void => {
    walking = looking = null;
    waiting = speed = [0, 0];
  };

  return {
    get stick() {
      return walking?.hasMoved ? walking.stick : null;
    },
    touch(finger, place, pageWidth) {
      if (!walking && place[0] < pageWidth * WALKING_SIDE) {
        walking = { finger, stick: { centre: place, thumb: place }, hasMoved: false };
      } else if (!looking) {
        looking = { finger, place };
        speed = [0, 0];
      }
    },
    move(finger, place) {
      if (walking?.finger === finger) {
        const { centre } = walking.stick;
        const [x, y] = [place[0] - centre[0], place[1] - centre[1]];
        const extra = Math.max(1 - STICK_REACH / Math.max(Math.hypot(x, y), 1), 0);
        walking = { finger, stick: { centre: [centre[0] + x * extra, centre[1] + y * extra], thumb: place }, hasMoved: walking.hasMoved || Math.hypot(x, y) > RESTING_REACH };
      } else if (looking?.finger === finger) {
        waiting = [waiting[0] + place[0] - looking.place[0], waiting[1] + place[1] - looking.place[1]];
        looking = { finger, place };
      }
    },
    lift(finger) {
      if (walking?.finger === finger) walking = null;
      if (looking?.finger === finger) looking = null;
    },
    letGo,
    read(seconds) {
      const moved: Point = [waiting[0] * RADIANS_PER_PIXEL, waiting[1] * RADIANS_PER_PIXEL];
      waiting = [0, 0];
      let look = moved;
      if (looking && seconds > 0) {
        const share = fade(seconds, SPEED_MEMORY_SECONDS);
        speed = [speed[0] + (moved[0] / seconds - speed[0]) * share, speed[1] + (moved[1] / seconds - speed[1]) * share];
      } else {
        const glided = GLIDE_SECONDS * fade(seconds, GLIDE_SECONDS);
        look = [moved[0] + speed[0] * glided, moved[1] + speed[1] * glided];
        const left = 1 - fade(seconds, GLIDE_SECONDS);
        speed = Math.hypot(...speed) < SLOWEST_GLIDE ? [0, 0] : [speed[0] * left, speed[1] * left];
      }
      const push: Point = walking ? minus(walking.stick.thumb, walking.stick.centre) : [0, 0];
      const reach = Math.hypot(...push);
      const strength = reach > RESTING_REACH ? Math.min((reach - RESTING_REACH) / (STICK_REACH - RESTING_REACH), 1) / reach : 0;
      return { forward: 0 - push[1] * strength, right: push[0] * strength, turn: look[0], tilt: look[1], hurry: false };
    },
  };
}
