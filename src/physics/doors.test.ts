import { describe, expect, test } from 'vitest';
import { findHoles } from '../home-builder/openings.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { findSwing } from '../scene-contract/doors.ts';
import { USUAL_SUN, type Home, type Point } from '../scene-contract/home.ts';
import { buildLeaf } from './doors.ts';
import { buildSolids, distanceToSolid } from './solids.ts';
import { BODY, createWorld, STEP_SECONDS } from './world.ts';

const TOUCH = 0.001;
const SECOND = Math.round(1 / STEP_SECONDS);

const twoRooms = (depth: number): Home => ({
  format: 1,
  rooms: [
    { id: 'near', outline: [[0, 0], [4, 0], [4, 4], [0, 4]], height: 2.7, floor: 'oak' },
    { id: 'far', outline: [[4.12, 0], [4.12 + depth, 0], [4.12 + depth, 4], [4.12, 4]], height: 2.7, floor: 'oak' },
  ],
  openings: [{ id: 'door', kind: 'door', wall: ['far', 3], at: 1.5, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' }],
  items: [],
  materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }],
  times: [{ id: 'day', sun: USUAL_SUN }],
  lamps: [],
});

async function build(home: Home) {
  expect(checkHome(JSON.stringify(home)).problems).toEqual([]);
  const swings = home.openings.filter((opening) => opening.kind === 'door').map((door) => findSwing(door, home.rooms));
  const solids = buildSolids(home, findHoles(home));
  const world = await createWorld(solids, swings);
  const walls = solids.filter(({ id, centre, half }) => id !== 'ground' && centre[1] - half[1] < BODY.height);
  const place = (): Point => [world.body.feet[0], world.body.feet[2]];
  const depthInLeaf = (): number => Math.max(...swings.map((swing, index) => BODY.radius - distanceToSolid(place(), buildLeaf(swing, world.doors[index]!.turn))));
  const depthInWall = (): number => Math.max(...walls.map((wall) => BODY.radius - distanceToSolid(place(), wall)));
  const wait = (steps: number, walk: Point = [0, 0]): void => {
    for (let step = 0; step < steps; step += 1) {
      world.body.step(walk[0] * STEP_SECONDS, walk[1] * STEP_SECONDS);
      expect(depthInLeaf()).toBeLessThan(TOUCH);
      expect(depthInWall()).toBeLessThan(TOUCH);
    }
  };
  return { ...world, door: world.doors[0]!, place, wait, swings, depthInLeaf, depthInWall };
}

test('a door opens to a right angle, closes again, and is solid', async () => {
  const { body, door, wait, place, findHit } = await build(twoRooms(4));
  body.placeAt(3, 2);
  wait(SECOND, [1.4, 0]);
  expect(place()[0]).toBeLessThan(4);
  expect(findHit([3, 1, 2], [1, 0, 0], 3)?.id).toBe('door');
  body.placeAt(3, 2);
  door.use();
  wait(SECOND);
  expect([door.turn, door.isMoving]).toEqual([1, false]);
  wait(SECOND * 2, [1.4, 0]);
  expect(place()[0]).toBeGreaterThan(5);
  door.use();
  wait(SECOND);
  expect([door.turn, door.isMoving]).toEqual([0, false]);
});

test('the leaf fills the opening when closed and reaches its full width into the room when open', async () => {
  const { body, door, wait, findHit } = await build(twoRooms(4));
  body.placeAt(1, 1);
  for (const height of [0.02, 1, 2.08]) for (const z of [1.61, 2.05, 2.49]) expect(findHit([3, height, z], [1, 0, 0], 2), `${z}, ${height}`).toMatchObject({ id: 'door', distance: expect.closeTo(1.08, 3) });
  door.use();
  wait(SECOND);
  for (const x of [4.14, 4.5, 5.01]) expect(findHit([x, 1, 3], [0, 0, -1], 2), `${x}`).toMatchObject({ id: 'door', distance: expect.closeTo(0.5, 3) });
  expect(findHit([5.03, 1, 3], [0, 0, -1], 2)).toBeNull();
  for (const z of [1.61, 2.05, 2.45]) expect(findHit([3, 1, z], [1, 0, 0], 3), `${z}`).toBeNull();
});

describe('someone standing in the path of the door', () => {
  const places = [4.4, 4.6, 4.9, 5.2].flatMap((x) => [0.3, 1, 1.6, 2, 2.4, 3].map((z): Point => [x, z]));

  test.each(places)('at %f, %f is walked back, never through', async (x, z) => {
    const { body, door, wait } = await build(twoRooms(4));
    body.placeAt(x, z);
    door.use();
    wait(SECOND * 3);
    expect(door.turn).toBe(1);
  });

  test('makes a closing door wait, and it closes once they leave', async () => {
    const { body, door, wait } = await build(twoRooms(4));
    body.placeAt(3.5, 1.95);
    door.use();
    wait(SECOND);
    wait(SECOND, [0.9, 0]);
    const stood = body.feet;
    door.use();
    wait(SECOND * 2);
    expect(body.feet).toEqual(stood);
    expect(door.turn).toBeGreaterThan(0.1);
    wait(SECOND * 2, [-1.4, 0]);
    expect(door.turn).toBe(0);
  });

  test('in a room too narrow to step back is not pushed into the wall: the door waits', async () => {
    const { body, door, wait, place } = await build(twoRooms(1));
    body.placeAt(4.8, 1.9);
    door.use();
    wait(SECOND * 3);
    const [x] = place();
    expect(x).toBeLessThan(4.12 + 1 - BODY.radius);
    expect(x).toBeGreaterThan(4.12 + BODY.radius);
  });
});

test('ten minutes of careless walking and door use never ends inside a door or a wall', async () => {
  const { body, door, swings, depthInLeaf, depthInWall } = await build(twoRooms(1.6));
  let seed = 7;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  body.placeAt(3.4, 2);
  let walk: Point = [0, 0];
  let deepest = -Infinity;
  let uses = 0;
  const visited = new Set<string>();
  for (let step = 0; step < 600 * SECOND; step += 1) {
    if (step % 20 === 0) {
      const [x, , z] = body.feet;
      const [toX, toZ] = [swings[0]!.hinge[0] + (random() - 0.5) * 3 - x, swings[0]!.hinge[1] + 0.45 + (random() - 0.5) * 2 - z];
      const speed = (random() * 3) / Math.max(Math.sqrt(toX * toX + toZ * toZ), 0.01);
      walk = [toX * speed * STEP_SECONDS, toZ * speed * STEP_SECONDS];
    }
    if (random() < 0.015) {
      door.use();
      uses += 1;
    }
    body.step(...walk);
    deepest = Math.max(deepest, depthInLeaf(), depthInWall());
    visited.add(body.feet[0] < 4.06 ? 'near' : 'far');
  }
  expect(deepest).toBeLessThan(TOUCH);
  expect(uses).toBeGreaterThan(200);
  expect([...visited].toSorted()).toEqual(['far', 'near']);
});
