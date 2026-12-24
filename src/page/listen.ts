import type { DesktopControls } from '../controls/desktop.ts';
import type { TouchControls } from '../controls/touch.ts';

const PIXELS_PER_LINE = 16;

export function listenToDesktop(canvas: HTMLCanvasElement, controls: DesktopControls): void {
  const rollsForwardUp = !/Mac/.test(navigator.platform);

  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (controls.press(event.code)) event.preventDefault();
  });
  addEventListener('keyup', (event) => {
    controls.release(event.code);
    if (event.key === 'Meta') controls.letGo();
  });
  addEventListener('blur', () => controls.letGo());
  document.addEventListener('visibilitychange', () => controls.letGo());

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button === 0) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' && canvas.hasPointerCapture(event.pointerId)) controls.drag(event.movementX, event.movementY);
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.ctrlKey) return;
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? PIXELS_PER_LINE : 1;
      controls.swipe(event.deltaX * scale, event.deltaY * scale * (rollsForwardUp ? -1 : 1));
    },
    { passive: false },
  );
}

export function listenToTouch(canvas: HTMLCanvasElement, controls: TouchControls): void {
  const isFinger = (event: PointerEvent): boolean => event.pointerType !== 'mouse';
  canvas.addEventListener('pointerdown', (event) => {
    if (!isFinger(event)) return;
    canvas.setPointerCapture(event.pointerId);
    controls.touch(event.pointerId, [event.clientX, event.clientY], canvas.clientWidth);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (isFinger(event)) controls.move(event.pointerId, [event.clientX, event.clientY]);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (event) => controls.lift(event.pointerId));

  addEventListener('blur', () => controls.letGo());
  document.addEventListener('visibilitychange', () => controls.letGo());
  const stop = (event: Event): void => {
    const isInPanel = event.type === 'touchmove' && event.target instanceof Element && event.target.closest('#panel') !== null;
    if (event.cancelable && !isInPanel) event.preventDefault();
  };
  for (const type of ['touchmove', 'gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(type, stop, { passive: false });
}

const USE_KEYS = ['KeyE', 'Enter', 'Space'];
const LONGEST_TAP_MS = 350;
const TAP_REACH = 10;

export function listenForDoors(canvas: HTMLCanvasElement, button: HTMLElement, useAhead: () => void, useAt: (across: number, up: number) => void): void {
  addEventListener('keydown', (event) => {
    const isForPage = event.metaKey || event.ctrlKey || event.altKey || event.repeat || event.target instanceof HTMLButtonElement;
    if (isForPage || !USE_KEYS.includes(event.code)) return;
    event.preventDefault();
    useAhead();
  });
  button.addEventListener('click', () => {
    useAhead();
    button.blur();
  });

  const pressed = new Map<number, { readonly x: number; readonly y: number; readonly time: number }>();
  canvas.addEventListener('pointerdown', ({ pointerId, clientX: x, clientY: y, timeStamp: time, button: which }) => {
    if (which === 0) pressed.set(pointerId, { x, y, time });
  });
  canvas.addEventListener('pointercancel', ({ pointerId }) => pressed.delete(pointerId));
  canvas.addEventListener('pointerup', ({ pointerId, clientX, clientY, timeStamp }) => {
    const start = pressed.get(pointerId);
    pressed.delete(pointerId);
    if (!start || timeStamp - start.time > LONGEST_TAP_MS || Math.hypot(clientX - start.x, clientY - start.y) > TAP_REACH) return;
    useAt((clientX / canvas.clientWidth) * 2 - 1, 1 - (clientY / canvas.clientHeight) * 2);
  });
}
