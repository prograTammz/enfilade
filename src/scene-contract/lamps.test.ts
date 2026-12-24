import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkHome } from './check-home.ts';
import { chooseTime, groupLamps } from './lamps.ts';

type Loose = Record<string, any>;

const LAMP = { id: 'lamp', make: { kind: 'floor-lamp', tall: 1.6, wide: 0.4, material: 'oak', shade: 'oak' }, room: 'main', at: [1, 3], turn: 0 };
const BULB = { id: 'bulb', item: 'lamp', lumens: 800, kelvin: 2700 };
const NIGHT = { id: 'night', sun: null, sky: null };

function read(change: (home: Loose) => void) {
  const home = JSON.parse(readFileSync(new URL('../../homes/fixtures/plain/home.json', import.meta.url), 'utf8')) as Loose;
  Object.assign(home, { lamps: [{ ...BULB }], times: [{ id: 'day', sun: { compass: 200, height: 30 } }, { ...NIGHT }] });
  home['items'].push({ ...LAMP });
  change(home);
  return checkHome(JSON.stringify(home));
}

describe('a home with lamps and times', () => {
  test('lights its lamps at night, and only then, unless a time says otherwise', () => {
    const { home, problems } = read((h) => {
      h['lamps'].push({ id: 'spot', room: 'side', at: [6, 1], height: 2.6, lumens: 500, kelvin: 3000, beam: 40, switch: 'ceiling' });
      h['times'].push({ id: 'dusk', sun: null, sky: null, on: ['ceiling'] });
    });
    expect(problems).toEqual([]);
    expect([...chooseTime(home!).on]).toEqual([]);
    expect([...chooseTime(home!, 'night').on]).toEqual(['bulb', 'ceiling']);
    expect([...chooseTime(home!, 'dusk').on]).toEqual(['ceiling']);
    expect(chooseTime(home!, 'noon').id).toBe('day');
  });

  test('lights lamps with the same switch, strength and colour together', () => {
    const { home } = read((h) => h['lamps'].push(...[{ id: 'one', switch: 'bulb' }, { id: 'cold', switch: 'bulb', kelvin: 4000 }, { id: 'alone' }].map((change) => ({ ...BULB, ...change }))));
    expect(groupLamps(home!.lamps).map(({ id, lamps }) => [id, lamps.map((lamp) => lamp.id)])).toEqual([['bulb-0', ['bulb', 'one']], ['bulb-1', ['cold']], ['alone-0', ['alone']]]);
  });

  test('still reads a home with one sun and one sky', () => {
    const { home, problems } = read((h) => {
      for (const name of ['lamps', 'times']) delete h[name];
      h['sun'] = { compass: 100, height: 12 };
    });
    expect(problems).toEqual([]);
    expect(chooseTime(home!)).toEqual({ id: 'day', sun: { compass: 100, height: 12 }, sky: null, on: new Set() });
    expect(home!.lamps).toEqual([]);
  });
});

test.each<[string, string, RegExp, RegExp, (home: Loose) => void]>([
  ['a lamp without its light', 'bulb', /"lumens" is missing/, /about 800/, (h) => delete h['lamps'][0].lumens],
  ['watts instead of kelvin', 'bulb', /"kelvin" is 60/, /2700 is warm/, (h) => (h['lamps'][0].kelvin = 60)],
  ['a lamp in an item that does not exist', 'bulb', /no item called "lmap"/, /"lamp"/, (h) => (h['lamps'][0].item = 'lmap')],
  ['a bulb in something that has none', 'bulb', /where the bulb of "table" is/, /Add "height"/, (h) => (h['lamps'][0].item = 'table')],
  ['a lamp that is nowhere', 'bulb', /"room" and "at" and "height" are missing/, /Add "item"/, (h) => delete h['lamps'][0].item],
  ['a lamp in two places', 'bulb', /also has its own "room"/, /goes where the item goes/, (h) => (h['lamps'][0].room = 'main')],
  ['a lamp outside its room', 'spot', /outside "main"/, /"at"/, (h) => h['lamps'].push({ id: 'spot', room: 'main', at: [7, 1], height: 2, lumens: 400, kelvin: 3000 })],
  ['a lamp above the ceiling', 'spot', /hangs at 3 m/, /at most 2\.7/, (h) => h['lamps'].push({ id: 'spot', room: 'main', at: [1, 1], height: 3, lumens: 400, kelvin: 3000 })],
  ['a strip with a beam', 'bulb', /both "beam" and "length"/, /for a spot/, (h) => Object.assign(h['lamps'][0], { beam: 30, length: 1 })],
  ['a switch that does not exist', 'night', /no switch called "bulbs"/, /"bulb"/, (h) => (h['times'][1].on = ['bulbs'])],
  ['two times with one name', 'day', /time "day" is described more than once/, /another "id"/, (h) => (h['times'][1].id = 'day')],
  ['a sun beside the times', 'home', /"times" and also its own "sun"/, /into one of the "times"/, (h) => (h['sun'] = { compass: 100, height: 12 })],
  ['a time with half a sun', 'day', /In "sun": "height" is missing/, /above the horizon/, (h) => delete h['times'][0].sun.height],
])('finds %s', (_mistake, item, problem, fix, change) => {
  const { problems } = read(change);
  expect(problems.map((found) => found.item)).toEqual([item]);
  expect(problems[0]!.problem).toMatch(problem);
  expect(problems[0]!.fix).toMatch(fix);
});
