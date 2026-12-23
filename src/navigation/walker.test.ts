import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { STILL, type Intent } from '../controls/intent.ts';
import { findHoles } from '../home-builder/openings.ts';
import { buildSolids, distanceToSolid } from '../physics/solids.ts';
import { createWorld } from '../physics/world.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Point } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import { walkThroughOpenings } from './scripted-walks.ts';
import { chooseStart, createWalker, WALK_SPEED } from './walker.ts';

const FORWARD: Intent = { ...STILL, forward: 1 };
const NEAREST_DRAWN = 0.06;

const readFixture = (name: string): Home => checkHome(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8')).home!;

async function standIn(name: string, place?: Point) {
  const home = readFixture(name);
  const holes = findHoles(home);
  const solids = buildSolids(home, holes);
  const { body } = await createWorld(solids);
  const start = chooseStart(home, holes);
  return { home, solids: solids.filter(({ id }) => id !== 'ground'), walker: createWalker(body, place ? { ...start, place } : start) };
}

describe.each(['plain', 'slanted'])('the %s home', (name) => {
  test('100 walks through each opening give no snags', async () => {
    const reports = Object.entries(await walkThroughOpenings(readFixture(name)));
    expect(reports.length).toBeGreaterThan(0);
    for (const [, report] of reports) {
      expect(report.walks).toBe(100);
      expect(report.snags).toEqual([]);
      expect(report.deepestContact).toBeLessThan(0.001);
    }
  });

  test('the walk starts inside, looking in', async () => {
    const { home, walker } = await standIn(name);
    const [x, , z] = walker.view.position;
    expect(home.rooms.some(({ outline }) => isInside([x, z], outline))).toBe(true);
    for (let frame = 0; frame < 60; frame += 1) walker.update(FORWARD, 1 / 60);
    const [endX, , endZ] = walker.view.position;
    expect(Math.hypot(endX - x, endZ - z)).toBeGreaterThan(1);
    expect(home.rooms.some(({ outline }) => isInside([endX, endZ], outline))).toBe(true);
  });

  test('the view never comes close enough to see through a wall', async () => {
    const { home, solids, walker } = await standIn(name);
    let nearest = Infinity;
    for (let direction = 0; direction < 48; direction += 1) {
      for (let frame = 0; frame < 150; frame += 1) {
        const { position } = walker.update({ ...FORWARD, hurry: true, right: 0.5, turn: frame === 0 ? 2.4 : 0.004 }, 1 / 60);
        const place: Point = [position[0], position[2]];
        const beside = solids.filter(({ centre, half }) => position[1] > centre[1] - half[1] && position[1] < centre[1] + half[1]);
        nearest = Math.min(nearest, ...beside.map((solid) => distanceToSolid(place, solid)));
      }
    }
    expect(nearest).toBeGreaterThan(NEAREST_DRAWN * 2);
    expect(nearest).toBeLessThan(0.4);
    const [x, , z] = walker.view.position;
    expect(home.rooms.some(({ outline }) => isInside([x, z], outline))).toBe(true);
  });
});

test.each([60, 120, 90])('at %i pictures a second the view moves evenly', async (rate) => {
  const { walker } = await standIn('plain', [2.5, 3.4]);
  const moves: number[] = [];
  for (let frame = 0; frame < rate * 1.2; frame += 1) {
    const before = walker.view.position;
    const after = walker.update(FORWARD, 1 / rate).position;
    if (frame > rate / 2) moves.push(Math.hypot(after[0] - before[0], after[2] - before[2]) * rate);
  }
  expect(moves.length).toBeGreaterThan(rate / 2);
  for (const speed of moves) expect(Math.abs(speed - WALK_SPEED)).toBeLessThan(WALK_SPEED * 0.03);
});

test('looking up stops before the view turns over, and turning has no end', async () => {
  const { walker } = await standIn('plain');
  const { yaw } = walker.view;
  const view = walker.update({ ...STILL, tilt: 9, turn: 20 }, 1 / 60);
  expect(view.pitch).toBeLessThan(Math.PI / 2);
  expect(view.yaw).toBeCloseTo(yaw + 20);
});

test('letting go brings the view to a complete stop within half a second', async () => {
  const { walker } = await standIn('plain', [2.5, 3.4]);
  for (let frame = 0; frame < 60; frame += 1) walker.update({ ...FORWARD, hurry: true }, 1 / 60);
  for (let frame = 0; frame < 30; frame += 1) walker.update(STILL, 1 / 60);
  const stopped = walker.view;
  for (let frame = 0; frame < 30; frame += 1) expect(walker.update(STILL, 1 / 120)).toEqual(stopped);
});
