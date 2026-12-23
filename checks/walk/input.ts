import type { Intent } from './person.ts';

/** Share of the stick's radius a thumb can move without walking. */
const DEAD_ZONE = 0.12;
/** Radians turned by dragging across the full height of the view. */
const DRAG_TURN = 2.2;
const KEY_TURN_PER_SECOND = 1.8;

type Walking = Pick<Intent, 'forward' | 'right'>;

export function toUnitCircle(right: number, forward: number): Walking {
  const length = Math.max(Math.hypot(right, forward), 1);
  return { right: right / length, forward: forward / length };
}

/** Turns a thumb's distance from the middle of the stick, in pixels, into walking. */
export function stickToWalk(x: number, y: number, radius: number): Walking {
  const right = x / radius;
  const forward = y === 0 ? 0 : -y / radius;
  return Math.hypot(right, forward) < DEAD_ZONE ? { right: 0, forward: 0 } : toUnitCircle(right, forward);
}

export interface Input {
  /** What the person wants now. Turning is counted since the last call. */
  read(seconds: number): Intent;
}

/** Keyboard, mouse and touch at once, so a tablet with a keyboard just works. */
export function createInput(view: HTMLElement, stick: HTMLElement): Input {
  const knob = stick.firstElementChild as HTMLElement;
  const keys = new Set<string>();
  let looking: { readonly id: number; x: number; y: number } | null = null;
  let steering: number | null = null;
  let walking: Walking = { right: 0, forward: 0 };
  let turn = 0;
  let tilt = 0;

  const moveStick = (x: number, y: number): void => {
    const radius = stick.clientWidth / 2;
    walking = stickToWalk(x, y, radius);
    const { right, forward } = toUnitCircle(x / radius, -y / radius);
    knob.style.translate = `${right * radius}px ${-forward * radius}px`;
  };
  const release = (event: PointerEvent): void => {
    if (event.pointerId === looking?.id) looking = null;
    if (event.pointerId !== steering) return;
    steering = null;
    moveStick(0, 0);
  };

  view.addEventListener('pointerdown', (event) => {
    if (looking !== null) return;
    looking = { id: event.pointerId, x: event.clientX, y: event.clientY };
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener('pointermove', (event) => {
    if (event.pointerId !== looking?.id) return;
    // The room follows the finger, like dragging a photo.
    turn += ((event.clientX - looking.x) / view.clientHeight) * DRAG_TURN;
    tilt += ((event.clientY - looking.y) / view.clientHeight) * DRAG_TURN;
    looking.x = event.clientX;
    looking.y = event.clientY;
  });
  const steer = (event: PointerEvent): void => {
    const { left, top, width, height } = stick.getBoundingClientRect();
    moveStick(event.clientX - left - width / 2, event.clientY - top - height / 2);
  };
  stick.addEventListener('pointerdown', (event) => {
    if (steering !== null) return;
    steering = event.pointerId;
    stick.setPointerCapture(event.pointerId);
    steer(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (event.pointerId === steering) steer(event);
  });
  for (const element of [view, stick]) {
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
  }

  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code.startsWith('Arrow')) event.preventDefault();
    keys.add(event.code);
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  // A key let go while another window is in front never reports it, and would leave the person walking.
  addEventListener('blur', () => keys.clear());

  const pressed = (...codes: readonly string[]): number => (codes.some((code) => keys.has(code)) ? 1 : 0);
  return {
    read(seconds) {
      const right = pressed('KeyD') - pressed('KeyA');
      const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown');
      const keyTurn = (pressed('ArrowLeft') - pressed('ArrowRight')) * KEY_TURN_PER_SECOND * seconds;
      const intent: Intent = {
        ...(right || forward ? toUnitCircle(right, forward) : walking),
        turn: turn + keyTurn,
        tilt,
        hurry: pressed('ShiftLeft', 'ShiftRight') === 1,
      };
      turn = 0;
      tilt = 0;
      return intent;
    },
  };
}
