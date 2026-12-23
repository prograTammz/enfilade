import { expect, test } from 'vitest';
import { DIVIDER, DOORWAY, MAIN, SOLIDS, type Solid } from '../room/room.ts';
import { contactDepth, createWalker, PERSON } from './world.ts';
import { planWalks, takeAllWalks } from './walks.ts';

const wall: Solid = { id: 'wall', kind: 'building', centre: [1, 1, 0], size: [0.2, 2, 4], colour: 0 };

/** Fills in both sides of the doorway, leaving an opening of the given width. */
function narrowTo(width: number): Solid[] {
  const fill = (DOORWAY.toZ - DOORWAY.fromZ - width) / 2;
  const side = (z: number): Solid => ({
    id: 'fill',
    kind: 'building',
    centre: [MAIN.width + DIVIDER / 2, DOORWAY.top / 2, z],
    size: [DIVIDER, DOORWAY.top, fill],
    colour: 0,
  });
  return [side(DOORWAY.fromZ + fill / 2), side(DOORWAY.toZ - fill / 2)];
}

test('contact depth is how far the body reaches into a wall', () => {
  const face = 0.9;
  expect(contactDepth([face - PERSON.radius - 0.1, 0, 0], wall)).toBe(0);
  expect(contactDepth([face - PERSON.radius + 0.03, 0, 0], wall)).toBeCloseTo(0.03, 10);
});

test('contact depth keeps growing once the middle of the body is inside', () => {
  expect(contactDepth([0.95, 0, 0], wall)).toBeCloseTo(PERSON.radius + 0.05, 10);
});

test('a wall overhead does not count as contact', () => {
  expect(contactDepth([1, 0, 0], { ...wall, centre: [1, 3.1, 0] })).toBe(0);
});

test('plans 100 different walks', () => {
  const walks = planWalks();
  expect(new Set(walks.map((walk) => JSON.stringify(walk))).size).toBe(100);
});

test('every walk snags when the doorway is narrower than the body', async () => {
  const solids = [...SOLIDS, ...narrowTo(PERSON.radius * 2 - 0.05)];
  const { snags } = takeAllWalks(await createWalker(solids), solids);
  expect(snags).toBe(100);
});

test('walking the same walks twice ends in exactly the same places', async () => {
  const [first, second] = [takeAllWalks(await createWalker(SOLIDS), SOLIDS), takeAllWalks(await createWalker(SOLIDS), SOLIDS)];
  expect(second.fingerprint).toBe(first.fingerprint);
});
