import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import { SOLIDS } from '../room/room.ts';
import { createPerson } from '../walk/person.ts';
import { createWalker } from '../walk/world.ts';
import { createTour, START } from './tour.ts';
import { judge } from './report.ts';

const steady = (seconds: number, ms: number): number[] => Array.from({ length: Math.round((seconds * 1000) / ms) }, () => ms);

test('passes three steady minutes at 60 fps', () => {
  expect(judge({ frameTimesMs: steady(180, 1000 / 60), reloads: 0 })).toMatchObject({ passed: true, tooLong: 0 });
});

test('allows for a clock that only counts whole milliseconds', () => {
  expect(judge({ frameTimesMs: [...steady(180, 16), 34], reloads: 0 }).passed).toBe(true);
  expect(judge({ frameTimesMs: [...steady(180, 16), 35], reloads: 0 }).passed).toBe(false);
});

test('fails a run that reloaded or stopped early', () => {
  expect(judge({ frameTimesMs: steady(180, 16), reloads: 1 }).passed).toBe(false);
  expect(judge({ frameTimesMs: steady(120, 16), reloads: 0 }).passed).toBe(false);
});

test('shows a phone slowing down as it heats up', () => {
  const { firstHalfMinuteFps, lastHalfMinuteFps } = judge({ frameTimesMs: [...steady(90, 1000 / 60), ...steady(90, 1000 / 30)], reloads: 0 });
  expect(Math.round(firstHalfMinuteFps)).toBe(60);
  expect(Math.round(lastHalfMinuteFps)).toBe(30);
});

test('the tour keeps visiting both rooms for three minutes', async () => {
  const camera = new PerspectiveCamera();
  const person = createPerson(await createWalker(SOLIDS), camera, START);
  const tour = createTour(camera);
  const lastVisit = { main: 0, dark: 0 };
  let longestAway = 0;
  person.update({ forward: 0, right: 0, turn: 0, tilt: 0, hurry: false }, 0);
  for (let i = 0; i < 180 * 60; i += 1) {
    person.update(tour(1 / 60), 1 / 60);
    if (camera.position.x < 2) lastVisit.main = i;
    if (camera.position.x > 6.5) lastVisit.dark = i;
    longestAway = Math.max(longestAway, i - Math.min(lastVisit.main, lastVisit.dark));
  }
  expect(longestAway / 60).toBeLessThan(40);
});
