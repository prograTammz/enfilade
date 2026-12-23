import { describe, expect, test } from 'vitest';
import { createDesktopControls } from './desktop.ts';

const FRAME = 1 / 120;

function readFor(controls: ReturnType<typeof createDesktopControls>, seconds: number) {
  return Array.from({ length: Math.round(seconds / FRAME) }, () => controls.read(FRAME));
}

describe('keys', () => {
  test('W walks forward until it is let go', () => {
    const controls = createDesktopControls();
    expect(controls.press('KeyW')).toBe(true);
    expect(controls.read(FRAME)).toMatchObject({ forward: 1, right: 0, hurry: false });
    controls.release('KeyW');
    expect(controls.read(FRAME)).toMatchObject({ forward: 0, right: 0 });
  });

  test('two directions at once are no faster than one', () => {
    const controls = createDesktopControls();
    for (const key of ['KeyW', 'KeyD', 'ArrowUp']) controls.press(key);
    const { forward, right } = controls.read(FRAME);
    expect(Math.hypot(forward, right)).toBeCloseTo(1);
  });

  test('left and right arrows turn, starting and stopping softly', () => {
    const controls = createDesktopControls();
    controls.press('ArrowLeft');
    const turns = readFor(controls, 1).map(({ turn }) => turn);
    expect(turns[0]).toBeGreaterThan(0);
    expect(turns[0]).toBeLessThan(turns.at(-1)! / 2);
    controls.release('ArrowLeft');
    expect(readFor(controls, 1).at(-1)!.turn).toBeCloseTo(0, 5);
  });

  test('other keys are left to the browser', () => {
    const controls = createDesktopControls();
    expect(controls.press('Tab')).toBe(false);
    expect(controls.press('KeyR')).toBe(false);
  });

  test('leaving the window lets go of everything', () => {
    const controls = createDesktopControls();
    controls.press('KeyW');
    controls.swipe(0, 60);
    controls.letGo();
    expect(controls.read(FRAME)).toMatchObject({ forward: 0, right: 0, hurry: false });
  });
});

describe('mouse and trackpad', () => {
  test('dragging moves the room with the pointer, once', () => {
    const controls = createDesktopControls();
    controls.drag(100, 40);
    const intent = controls.read(FRAME);
    expect(intent.turn).toBeCloseTo(0.25);
    expect(intent.tilt).toBeCloseTo(0.1);
    expect(controls.read(FRAME)).toMatchObject({ turn: 0, tilt: 0 });
  });

  test('a swipe walks and fades out within a second', () => {
    const controls = createDesktopControls();
    controls.swipe(0, 60);
    const steps = readFor(controls, 1).map(({ forward }) => forward);
    expect(steps[0]).toBeCloseTo(1);
    expect(steps.at(-1)).toBe(0);
  });

  test('a swipe walks equally far at 60 and 120 pictures a second', () => {
    const distance = (rate: number): number => {
      const controls = createDesktopControls();
      controls.swipe(0, 45);
      return Array.from({ length: rate }, () => controls.read(1 / rate).forward / rate).reduce((sum, part) => sum + part, 0);
    };
    expect(Math.abs(distance(60) / distance(120) - 1)).toBeLessThan(0.05);
  });
});
