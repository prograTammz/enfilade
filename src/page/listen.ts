import type { DesktopControls } from '../controls/desktop.ts';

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
