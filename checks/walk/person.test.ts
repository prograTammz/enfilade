import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import { SOLIDS } from '../room/room.ts';
import { stickToWalk, toUnitCircle } from './input.ts';
import { createPerson, STILL, type Intent } from './person.ts';
import { createWalker, PERSON } from './world.ts';

const forwards: Intent = { ...STILL, forward: 1 };

async function start(): Promise<{ camera: PerspectiveCamera; person: ReturnType<typeof createPerson> }> {
  const camera = new PerspectiveCamera();
  // Facing the doorway along x, from the middle of the main room's near side.
  return { camera, person: createPerson(await createWalker(SOLIDS), camera, { x: 0.5, z: 1.2, facing: -Math.PI / 2 }) };
}

test('walking diagonally is no faster than walking straight', () => {
  const { right, forward } = toUnitCircle(1, 1);
  expect(Math.hypot(right, forward)).toBeCloseTo(1, 10);
  expect(toUnitCircle(0.3, 0)).toEqual({ right: 0.3, forward: 0 });
});

test('the stick ignores a resting thumb and stops at its edge', () => {
  expect(stickToWalk(3, 3, 60)).toEqual({ right: 0, forward: 0 });
  expect(stickToWalk(0, -600, 60)).toEqual({ right: 0, forward: 1 });
});

test('covers the same distance at 120 and 30 frames a second', async () => {
  const distances = [];
  for (const rate of [120, 30]) {
    const { camera, person } = await start();
    for (let i = 0; i < rate; i += 1) person.update(forwards, 1 / rate);
    distances.push(camera.position.x - 0.5);
  }
  expect(distances[0]).toBeGreaterThan(1);
  expect(Math.abs(distances[0]! - distances[1]!)).toBeLessThan(0.02);
});

test('looking up and down stops before the view flips over', async () => {
  const { camera, person } = await start();
  person.update({ ...STILL, tilt: 10 }, 1 / 60);
  expect(camera.rotation.x).toBeLessThan(Math.PI / 2);
});

test('the eyes never come closer to a wall than the body allows', async () => {
  const { camera, person } = await start();
  let seed = 1;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let closest = Infinity;
  for (let i = 0; i < 60 * 60; i += 1) {
    // A new direction about twice a second, always hurrying.
    if (i % 30 === 0) person.update({ ...STILL, turn: random() * 6 }, 0);
    person.update({ ...forwards, hurry: true }, 1 / 60);
    for (const { centre, size } of SOLIDS) {
      const gaps = camera.position.toArray().map((at, axis) => Math.max(Math.abs(at - centre[axis]!) - size[axis]! / 2, 0));
      closest = Math.min(closest, Math.hypot(...gaps));
    }
  }
  // A nearer wall than this would be cut open by the camera's near plane, 5 cm away and wider at its corners.
  expect(closest).toBeGreaterThan(PERSON.radius - 0.01);
});
