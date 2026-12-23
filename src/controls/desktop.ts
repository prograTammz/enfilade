import { fade, type Controls } from './intent.ts';

type Action = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'hurry';

const KEYS: Readonly<Record<string, Action>> = {
  KeyW: 'forward',
  KeyS: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ShiftLeft: 'hurry',
  ShiftRight: 'hurry',
};

const RADIANS_PER_DRAGGED_PIXEL = 0.0025;
const RADIANS_PER_SWIPED_PIXEL = 0.0022;
const PIXELS_PER_FULL_PUSH = 60;
const SWIPE_FADE_SECONDS = 0.12;
const SLOWEST_PUSH = 0.1;
const TURN_SPEED = 1.8;
const TURN_EASE_SECONDS = 0.08;
const SLOWEST_TURN = 0.02;

export interface DesktopControls extends Controls {
  press(key: string): boolean;
  release(key: string): void;
  drag(right: number, down: number): void;
  swipe(right: number, down: number): void;
}

const clamp = (value: number, most: number): number => Math.min(Math.max(value, -most), most);

export function createDesktopControls(): DesktopControls {
  const held = new Set<string>();
  let turn = 0;
  let tilt = 0;
  let push = 0;
  let turnSpeed = 0;
  const isHeld = (action: Action): number => ([...held].some((key) => KEYS[key] === action) ? 1 : 0);

  return {
    press(key) {
      if (!(key in KEYS)) return false;
      held.add(key);
      return true;
    },
    release: (key) => void held.delete(key),
    drag(right, down) {
      turn += right * RADIANS_PER_DRAGGED_PIXEL;
      tilt += down * RADIANS_PER_DRAGGED_PIXEL;
    },
    swipe(right, down) {
      turn -= right * RADIANS_PER_SWIPED_PIXEL;
      push = clamp(push + down / PIXELS_PER_FULL_PUSH, 2);
    },
    letGo() {
      held.clear();
      push = 0;
    },
    read(seconds) {
      const wantedTurn = (isHeld('turnLeft') - isHeld('turnRight')) * TURN_SPEED;
      turnSpeed += (wantedTurn - turnSpeed) * fade(seconds, TURN_EASE_SECONDS);
      if (Math.abs(wantedTurn - turnSpeed) < SLOWEST_TURN) turnSpeed = wantedTurn;
      const wanted = [isHeld('forward') - isHeld('back') + clamp(push, 1), isHeld('right') - isHeld('left')] as const;
      const length = Math.max(Math.hypot(...wanted), 1);
      const intent = { forward: wanted[0] / length, right: wanted[1] / length, turn: turn + turnSpeed * seconds, tilt, hurry: isHeld('hurry') === 1 };
      push *= 1 - fade(seconds, SWIPE_FADE_SECONDS);
      if (Math.abs(push) < SLOWEST_PUSH) push = 0;
      turn = tilt = 0;
      return intent;
    },
  };
}
