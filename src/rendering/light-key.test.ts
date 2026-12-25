import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import { findLightKey } from './light-key.ts';
import { listLightParts } from './light-parts.ts';

const text = readFileSync(new URL('../../homes/fixtures/sunny/home.json', import.meta.url), 'utf8');
const picture = new Uint8Array([1, 2, 3]);

function keyAfter(change: (home: any) => void, sky = picture, models: ReadonlyMap<string, Uint8Array> = new Map()): string {
  const value = JSON.parse(text);
  change(value);
  const { home, problems } = checkHome(JSON.stringify(value));
  expect(problems).toEqual([]);
  return findLightKey(home!, listLightParts(home!)[0]!, sky, models);
}

const lampsKeyAfter = (change: (home: any) => void): string => {
  const value = JSON.parse(text);
  value.lamps = [{ id: 'near', room: 'room', at: [1, 1], height: 2, lumens: 800, kelvin: 2700, switch: 'both' }, { id: 'far', room: 'room', at: [3, 1], height: 2, lumens: 800, kelvin: 2700, switch: 'both' }];
  change(value);
  const { home, problems } = checkHome(JSON.stringify(value));
  expect(problems).toEqual([]);
  const parts = listLightParts(home!);
  expect(parts.map(({ file }) => file)).toEqual(['light/at-day.bin', 'light/lamps.bin']);
  return findLightKey(home!, parts[1]!, null, new Map());
};

const RUG = { id: 'rug', make: { kind: 'rug', width: 1, depth: 1, thickness: 0.02, material: 'stripes' }, room: 'room', at: [2, 2], turn: 0 };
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
  ['furniture', (home) => home.items.push(RUG)],
])('%s needs a new bake', (_name, change) => {
  expect(keyAfter(change)).not.toBe(usual);
});

test('a gap under a door needs no new bake', () => {
  expect(keyAfter((home) => (home.openings.find((opening: any) => opening.kind === 'door').gap = 0.012))).toBe(usual);
});

test('another sky picture needs a new bake', () => {
  expect(keyAfter(() => {}, new Uint8Array([1, 2, 4]))).not.toBe(usual);
});

test.each<[string, (home: any) => void]>([
  ['the same home', () => {}],
  ['the order of names in the file', (home) => (home.openings[0] = Object.fromEntries(Object.entries(home.openings[0]).toReversed()))],
  ['a colour that nothing uses', (home) => home.materials.push({ id: 'velvet', colour: '#703040', roughness: 0.9 })],
  ['a rougher floor', (home) => (home.materials[0].roughness = 0.9)],
])('%s keeps the light', (_name, change) => {
  expect(keyAfter(change)).toBe(usual);
});

test('another place, colour or shape of furniture needs a new bake', () => {
  const add = (at: readonly number[], colour: string) => (home: any): void => {
    home.materials.push({ id: 'velvet', colour, roughness: 0.9 });
    home.items.push({ ...RUG, at, make: { ...RUG.make, material: 'velvet' } });
  };
  const shapes = (last: number): ReadonlyMap<string, Uint8Array> => new Map([['chair', new Uint8Array([1, last])]]);
  const keys = [keyAfter(add([2, 2], '#703040')), keyAfter(add([2, 2.1], '#703040')), keyAfter(add([2, 2], '#703041')), keyAfter(() => {}, picture, shapes(1)), keyAfter(() => {}, picture, shapes(2)), usual];
  expect(new Set(keys).size).toBe(keys.length);
});

test('lamps need a new bake when they move or are switched apart, but not for another sun, strength or colour', () => {
  const before = lampsKeyAfter(() => {});
  const change = (values: object) => (home: any) => home.lamps.forEach((lamp: object) => Object.assign(lamp, values));
  expect(lampsKeyAfter(change({ lumens: 300, kelvin: 4000 }))).toBe(before);
  expect(lampsKeyAfter((home) => (home.sun.compass = 251))).toBe(before);
  expect(lampsKeyAfter(change({ height: 1.9 }))).not.toBe(before);
  expect(lampsKeyAfter((home) => (home.lamps[0].kelvin = 4000))).not.toBe(before);
});

test('every time of day with light from outside has its own file, and a dark night has none', () => {
  const { home } = checkHome(JSON.stringify({ ...JSON.parse(text), sun: undefined, sky: undefined, times: [{ id: 'noon', sun: { compass: 180, height: 50 } }, { id: 'night', sun: null, sky: null }] }));
  expect(listLightParts(home!).map(({ file }) => file)).toEqual(['light/at-noon.bin']);
});
