import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHome } from './check-home.ts';

type Loose = Record<string, any>;

const LAMP = { id: 'lamp', make: { kind: 'floor-lamp', tall: 1.6, wide: 0.4, material: 'oak', shade: 'oak' }, room: 'main', at: [1, 3], turn: 0 };
const BULB = { id: 'bulb', item: 'lamp', lumens: 800, kelvin: 2700 };

function read(change: (home: Loose) => void) {
  const home = JSON.parse(readFileSync(new URL('../../homes/fixtures/plain/home.json', import.meta.url), 'utf8')) as Loose;
  Object.assign(home, { lamps: [{ ...BULB }] });
  home['items'].push({ ...LAMP });
  change(home);
  return checkHome(JSON.stringify(home));
}

test('a home lists its lamps', () => {
  const { home, problems } = read((h) => h['lamps'].push({ id: 'spot', room: 'side', at: [6, 1], height: 2.6, lumens: 500, kelvin: 3000, beam: 40, switch: 'ceiling' }));
  expect(problems).toEqual([]);
  expect(home!.lamps.map(({ id }) => id)).toEqual(['bulb', 'spot']);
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
])('finds %s', (_mistake, item, problem, fix, change) => {
  const { problems } = read(change);
  expect(problems.map((found) => found.item)).toEqual([item]);
  expect(problems[0]!.problem).toMatch(problem);
  expect(problems[0]!.fix).toMatch(fix);
});
