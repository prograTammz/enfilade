import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import { findLightKey } from './light-key.ts';

const text = readFileSync(new URL('../../homes/fixtures/sunny/home.json', import.meta.url), 'utf8');
const picture = new Uint8Array([1, 2, 3]);

function keyAfter(change: (home: any) => void, sky = picture): string {
  const value = JSON.parse(text);
  change(value);
  const { home, problems } = checkHome(JSON.stringify(value));
  expect(problems).toEqual([]);
  return findLightKey(home!, sky);
}

const usual = keyAfter(() => {});

test.each<[string, (home: any) => void]>([
  ['a moved wall', (home) => (home.rooms[0].outline[1][0] = home.rooms[0].outline[2][0] = 5.01)],
  ['a higher room', (home) => (home.rooms[0].height = 2.8)],
  ['a wider window', (home) => (home.openings[0].width = 1.7)],
  ['another colour', (home) => (home.materials[0].colour = '#b0a091')],
  ['another finish', (home) => (home.rooms[0].walls = 'stripes')],
  ['another door colour', (home) => home.materials.push({ id: 'door', colour: '#335544', roughness: 0.5 })],
  ['a turned sun', (home) => (home.sun.compass = 251)],
  ['a turned sky', (home) => (home.sky.sunAt = 217)],
])('%s needs a new bake', (_name, change) => {
  expect(keyAfter(change)).not.toBe(usual);
});

test('another sky picture needs a new bake', () => {
  expect(keyAfter(() => {}, new Uint8Array([1, 2, 4]))).not.toBe(usual);
});

test.each<[string, (home: any) => void]>([
  ['the same home', () => {}],
  ['the order of names in the file', (home) => (home.openings[0] = Object.fromEntries(Object.entries(home.openings[0]).toReversed()))],
  ['furniture', (home) => home.items.push({ id: 'chair', model: 'chair', room: 'room', at: [2, 2], turn: 0 })],
  ['a colour that only furniture uses', (home) => home.materials.push({ id: 'velvet', colour: '#703040', roughness: 0.9 })],
  ['a rougher floor', (home) => (home.materials[0].roughness = 0.9)],
])('%s keeps the light', (_name, change) => {
  expect(keyAfter(change)).toBe(usual);
});
