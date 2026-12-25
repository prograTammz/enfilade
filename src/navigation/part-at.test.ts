import { readFileSync } from 'node:fs';
import { beforeEach, expect, test } from 'vitest';
import { openWorkshop } from '../asset-pipeline/make.ts';
import { meet, placeJoints } from '../home-builder/joints.ts';
import { placeItems } from '../home-builder/items.ts';
import { findHoles } from '../home-builder/openings.ts';
import { minus3, type Vec3 } from '../home-builder/surface.ts';
import type { MovingPart } from '../physics/moving-parts.ts';
import { buildItemBlocks, buildSolids, distanceToSolid } from '../physics/solids.ts';
import { BODY, createWorld, STEP_SECONDS, type World } from '../physics/world.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { findPartAt } from './part-at.ts';

const REACH = 1.9;
const SECOND = Math.round(1 / STEP_SECONDS);
const home = checkHome(readFileSync('homes/fixtures/kitchen/home.json', 'utf8')).home!;
const { shapeOf, made } = openWorkshop(new Map());
const placed = placeItems(home.items, shapeOf);
const joints = placeJoints(placed, made);

let world: World;
beforeEach(async () => {
  world = await createWorld([...buildSolids(home, findHoles(home)), ...placed.flatMap(buildItemBlocks)], [], joints);
});

const partOf = (id: string): MovingPart => world.parts.find(({ place }) => place.joint.id === id)!;
const aim = (from: Vec3, to: Vec3): string | undefined => {
  const way = minus3(to, from);
  const length = Math.hypot(...way);
  return findPartAt(world, from, way.map((part) => part / length) as unknown as Vec3, REACH)?.place.joint.id;
};
const standAt = (x: number, z: number): void => world.body.placeAt(x, z);
const wait = (steps: number): void => {
  for (let step = 0; step < steps; step += 1) world.body.step(0, 0);
};
const depthInBody = (part: MovingPart): number => BODY.radius - distanceToSolid([world.body.feet[0], world.body.feet[2]], { id: '', ...part.reach });

test('looking at a front finds it, and nothing is found past arm’s reach', () => {
  expect(aim([1, 1.6, 1.6], [0.5, 0.5, 0.6])).toBe('low-row/1');
  expect(aim([1.2, 1.6, 1.6], [1.2, 0.76, 0.6])).toBe('low-row/2-1');
  expect(aim([1.2, 1.6, 1.6], [1.2, 0.2, 0.6])).toBe('low-row/2-3');
  expect(aim([0.6, 1.6, 1.2], [0.6, 1.9, 0.35])).toBe('high-row/1-left');
  expect(aim([0.65, 1.6, 1.2], [0.65, 1.9, 0.35])).toMatch(/high-row\/1-(left|right)/);
  expect(aim([1.4, 1.6, 2.9], [1.2, 0.76, 0.6])).toBeUndefined();
  expect(aim([1.4, 1.6, 1.2], [1.4, 1.2, 0])).toBeUndefined();
});

test('a front behind the worktop cannot be reached through it', () => {
  expect(aim([1.2, 1.6, 0.4], [1.2, 0.5, 0.5])).toBeUndefined();
});

test('a drawer opens all the way when nobody is in front, and shuts again', () => {
  standAt(2.6, 2.4);
  const drawer = partOf('low-row/2-2');
  drawer.use();
  wait(SECOND);
  expect(drawer.share).toBe(1);
  expect(aim([1.2, 1.6, 1.8], [1.2, 0.5, 1.05])).toBe('low-row/2-2');
  expect(aim([1.2, 1.2, 1.5], [1.2, 0.5, 0.6])).toBe('low-row/2-2');
  drawer.use();
  wait(SECOND);
  expect(drawer.share).toBe(0);
});

test('a drawer waits for a person instead of going through them', () => {
  standAt(1.2, 0.95);
  const drawer = partOf('low-row/2-2');
  drawer.use();
  for (let step = 0; step < SECOND; step += 1) {
    wait(1);
    expect(depthInBody(drawer)).toBeLessThan(0.001);
  }
  expect(drawer.share).toBeLessThan(0.9);
  for (let step = 0; step < SECOND; step += 1) world.body.step(0, 0.01);
  expect(drawer.share).toBe(1);
});

test('two fronts that would meet never pass through each other', () => {
  standAt(2.6, 2.4);
  for (const part of world.parts) part.use();
  for (let step = 0; step < SECOND * 2; step += 1) {
    wait(1);
    const open = world.parts.filter(({ share }) => share > 0.02);
    for (const [index, one] of open.entries()) for (const other of open.slice(index + 1)) {
      const areNeighbours = one.place.placed.item.id === other.place.placed.item.id;
      if (!areNeighbours) expect(meet(one.reach, other.reach), `${one.place.joint.id} and ${other.place.joint.id}`).toBe(false);
    }
  }
  expect(world.parts.filter(({ share }) => share === 1).length).toBeGreaterThan(4);
});
