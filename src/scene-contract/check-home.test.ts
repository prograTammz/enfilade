import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHome } from './check-home.ts';

type Loose = Record<string, any>;

const fixture = (name: string): string => readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8');

function broken(change: (home: Loose) => void, name = 'plain'): string {
  const home = JSON.parse(fixture(name)) as Loose;
  change(home);
  return JSON.stringify(home);
}

function addNorth(home: Loose, x: number): void {
  home.rooms.push({ id: 'north', outline: [[x, -3], [8, -3], [8, -0.12], [x, -0.12]], height: 2.7, floor: 'oak' });
  home.openings.push({ id: 'north-door', kind: 'door', wall: ['north', 0], at: 1, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' });
}

test.each(['plain', 'slanted'])('the %s fixture has no problems', (name) => {
  const { home, problems } = checkHome(fixture(name));
  expect(problems).toEqual([]);
  expect(home?.rooms).toHaveLength(2);
});

test.each<[string, string, RegExp, RegExp, (home: Loose) => void]>([
  ['a window wider than its wall', 'window', /6 m wide.*side 0 of "main" is 5 m long/, /"width" to at most 3\.5/, (h) => (h.openings[0].width = 6)],
  ['a window taller than its room', 'window', /top is at 3\.2 m.*"main" is 2\.7 m high/, /"height" to at most 1\.8/, (h) => (h.openings[0].height = 2.3)],
  ['a floor that is not in the materials', 'main', /floor of "main" uses "marble"/, /"id": "marble"/, (h) => (h.rooms[0].floor = 'marble')],
  ['a wall material with a typing mistake', 'side', /walls of "side" uses "plastr"/, /Did you mean "plaster"/, (h) => (h.rooms[1].walls = 'plastr')],
  ['a basin on a cabinet of an unknown material', 'basin', /cabinet of "basin" uses "wallnut"/, /"id": "wallnut"/, (h) => h.items.push({ id: 'basin', make: { kind: 'basin', width: 0.7, depth: 0.46, tall: 0.55, material: 'oak', cabinet: 'wallnut', metal: 'oak' }, room: 'main', at: [1, 1], turn: 0, height: 0.3 })],
  ['skirting boards of an unknown material', 'main', /skirting of "main" uses "plastr"/, /Did you mean "plaster"/, (h) => (h.rooms[0].skirting = { material: 'plastr' })],
  ['a window frame of an unknown material', 'window', /frame of "window" uses "gold"/, /"id": "gold"/, (h) => (h.openings[0].frame = { material: 'gold' })],
  ['a material described twice', 'oak', /more than once/, /Keep one/, (h) => h.materials.push({ ...h.materials[0] })],
  ['a metal that is a word', 'oak', /"metal" is "yes"/, /true for bare metal/, (h) => (h.materials[0].metal = 'yes')],
  ['a colour that is not a colour', 'oak', /"colour" is "brown"/, /"#b08a5e"/, (h) => (h.materials[0].colour = 'brown')],
  ['more wear than there is', 'oak', /"wear" is 2/, /between 0 for brand-new and 1 for worn/, (h) => (h.materials[0].wear = 2)],
  ['a texture outside the home folder', 'oak', /"texture" is/, /"covers" is how many metres/, (h) => (h.materials[0].texture = { folder: '../secret', covers: 1 })],
  ['a sun below the horizon', 'sun', /"height" is -4/, /between 1 and 90/, (h) => (h.sun = { compass: 200, height: -4 })],
  ['a sun without a direction', 'sun', /"compass" is missing/, /270 towards smaller x/, (h) => (h.sun = { height: 20 })],
  ['a sky that is not a picture', 'sky', /"picture" is "blue"/, /sky\/park\.webp/, (h) => (h.sky = { picture: 'blue', sunAt: 0 })],
  ['two openings in the same place', 'second-window', /overlaps "window"/, /"at"/, (h) => h.openings.push({ ...h.openings[0], id: 'second-window', at: 3 })],
  ['an opening in a room that does not exist', 'window', /no room called "mian"/, /"main"/, (h) => (h.openings[0].wall[0] = 'mian')],
  ['an opening on a side that does not exist', 'window', /"main" has no side 7/, /0 to 3/, (h) => (h.openings[0].wall[1] = 7)],
  ['a doorway that runs into a wall', 'between', /only partly into "side"/, /"at"/, (h) => h.rooms[1].outline.splice(0, 4, [5.12, 2], [8.12, 2], [8.12, 6], [5.12, 6])],
  ['rooms that overlap', 'side', /overlaps "main"/, /Move/, (h) => (h.rooms[1].outline = [[4, 0], [8, 0], [8, 4], [4, 4]])],
  ['rooms with no space for a wall', 'side', /no space for a wall/, /0\.05 m/, (h) => (h.rooms[1].outline = [[5, 0], [8, 0], [8, 4], [5, 4]])],
  ['an outline that crosses itself', 'side', /crosses itself/, /order/, (h) => (h.rooms[1].outline = [[5.12, 0], [8.12, 4], [8.12, 0], [5.12, 4]])],
  ['a room nobody can enter', 'side', /cannot be reached/, /door.*passage/, (h) => h.openings.splice(2, 1)],
  ['an item outside its room', 'table', /outside "main"/, /"room" to "side"/, (h) => (h.items[0].at = [6, 2])],
  ['a window that looks half into a room', 'window', /only partly into "north"/, /"at"/, (h) => addNorth(h, 2)],
  ['a door taller than the room behind it', 'between', /top is at 2\.6 m.*"side" is 2\.4 m high/, /"height" to at most 2\.4/, (h) => { h.rooms[1].height = 2.4; h.openings[2].height = 2.6; }],
  ['a window behind the outer wall of another room', 'window', /blocked by an outer wall of "north"/, /away from that corner/, (h) => addNorth(h, 3.7)],
  ['two things with the same id', 'main', /used 2 times/, /different "id"/, (h) => (h.items[0].id = 'main')],
])('finds %s', (_mistake, item, problem, fix, change) => {
  const { problems } = checkHome(broken(change));
  expect(problems.map((found) => found.item)).toEqual([item]);
  expect(problems[0]!.problem).toMatch(problem);
  expect(problems[0]!.fix).toMatch(fix);
});

test.each<[string, string, RegExp, RegExp, (home: Loose) => void]>([
  ['a misspelled name', 'window', /"heigth" is not known/, /Did you mean "height"/, (h) => (h.openings[0] = { ...h.openings[0], heigth: 1.4 })],
  ['a missing value', 'side', /"height" is missing/, /number of metres/, (h) => delete h.rooms[1].height],
  ['a throw that lies on nothing', 'throw', /not on anything/, /Add "on"/, (h) => h.items.push({ id: 'throw', make: { kind: 'throw', width: 1, depth: 1, material: 'oak' }, room: 'main', at: [1, 1], turn: 0 })],
  ['a toilet no visitor could sit on', 'toilet', /In "make": "tall" is 4/, /between 0\.7 and 1\.1/, (h) => h.items.push({ id: 'toilet', make: { kind: 'toilet', width: 0.37, depth: 0.64, tall: 4, material: 'oak', metal: 'oak' }, room: 'main', at: [1, 1], turn: 0 })],
  ['books without a shelf', 'novels', /not on anything/, /shelf to fill/, (h) => h.items.push({ id: 'novels', make: { kind: 'books', width: 1, depth: 0.2, material: 'oak', paper: 'oak' }, room: 'main', at: [1, 1], turn: 0 })],
  ['book covers without a colour code', 'pile', /In "make": "colours" is \["red"\]/, /"#27405e"/, (h) => h.items.push({ id: 'pile', make: { kind: 'book-pile', count: 3, material: 'oak', paper: 'oak', colours: ['red'] }, room: 'main', at: [1, 1], turn: 0 })],
  ['a window frame with half a pane', 'window', /In "frame": "panes" is 1.5/, /whole number of panes/, (h) => (h.openings[0].frame = { panes: 1.5 })],
  ['skirting boards that are a word', 'main', /"skirting" is "none"/, /null for no skirting boards/, (h) => (h.rooms[0].skirting = 'none')],
  ['a door casing with a misspelled size', 'front-door', /In "casing": "widths" is not known/, /Did you mean "width"/, (h) => (h.openings[1].casing = { widths: 0.1 })],
  ['centimetres instead of metres', 'main', /"height" is 270/, /between 1\.8 and 20/, (h) => (h.rooms[0].height = 270)],
  ['a sill on a door', 'front-door', /"sill" is not known/, /Remove/, (h) => (h.openings[1].sill = 0)],
  ['a kind that does not exist', 'window', /"kind" is "hatch"/, /"window", "door" or "passage"/, (h) => (h.openings[0].kind = 'hatch')],
  ['a door without hinges', 'front-door', /"hinge" is missing/, /"start" or "end"/, (h) => delete h.openings[1].hinge],
  ['a swing that does not exist', 'front-door', /"swing" is "left"/, /"in" or "out"/, (h) => (h.openings[1].swing = 'left')],
  ['a newer format', 'home', /"format" is 2/, /1/, (h) => (h.format = 2)],
])('finds %s', (_mistake, item, problem, fix, change) => {
  const { home, problems } = checkHome(broken(change));
  expect(home).toBeNull();
  expect(problems.map((found) => found.item)).toEqual([item]);
  expect(problems[0]!.problem).toMatch(problem);
  expect(problems[0]!.fix).toMatch(fix);
});

test('a home may leave out skirting boards, casings and window frames', () => {
  const { home, problems } = checkHome(broken((h) => {
    h.rooms[0].skirting = null;
    h.openings[0].frame = null;
    h.openings[1].casing = null;
  }));
  expect(problems).toEqual([]);
  expect(home!.rooms[0]!.skirting).toBeNull();
});

test('says where the file stops being valid JSON', () => {
  const { problems } = checkHome('{\n  "format": 1,\n  "rooms": [,]\n}');
  expect(problems).toHaveLength(1);
  expect(problems[0]!.problem).toMatch(/line 3/);
});

test('reports every mistake at once, without blaming other items for a broken one', () => {
  const { problems } = checkHome(broken((h) => {
    h.rooms[1].height = 270;
    h.openings[0].width = 6;
    h.items[0].at = [20, 20];
  }));
  expect(problems.map((found) => found.item).toSorted()).toEqual(['side', 'table', 'window']);
});

test('names an item by its place when it has no id', () => {
  expect(checkHome(broken((h) => delete h.items[0].id)).problems[0]!.item).toBe('items[0]');
});

test('accepts an outline drawn in either direction', () => {
  const turned = broken((h) => {
    h.rooms[1].outline.reverse();
  });
  expect(checkHome(turned).problems).toEqual([]);
});

test('follows the fix for a slanted wall', () => {
  const { problems } = checkHome(broken((h) => (h.openings[0].at = 2.8), 'slanted'));
  expect(problems.map((found) => found.item)).toEqual(['slanted-door']);
  const limit = Number(/"at" to at most ([\d.]+)/.exec(problems[0]!.fix)![1]);
  expect(checkHome(broken((h) => (h.openings[0].at = limit), 'slanted')).problems).toEqual([]);
});

function placesIn(value: unknown, path: readonly (string | number)[] = []): readonly (readonly (string | number)[])[] {
  if (typeof value !== 'object' || value === null) return [path];
  const names = Array.isArray(value) ? [...value.keys()] : Object.keys(value);
  return [path, ...names.flatMap((name) => placesIn((value as Loose)[name], [...path, name]))];
}

test('never crashes, whatever a value is replaced with', () => {
  const nonsense = [null, true, '', 'main', -1, 0, 1e9, [], {}, [[]], [[0, 0], [0, 0], [0, 0]], { id: 'x' }];
  for (const name of ['plain', 'slanted']) {
    for (const path of placesIn(JSON.parse(fixture(name)))) {
      for (const value of nonsense) {
        const wrapped = { home: JSON.parse(fixture(name)) } as Loose;
        const steps = ['home', ...path];
        const parent = steps.slice(0, -1).reduce<Loose>((current, step) => current[step], wrapped);
        parent[steps.at(-1)!] = value;
        const { home, problems } = checkHome(JSON.stringify(wrapped.home) ?? '');
        for (const problem of problems) expect(problem).toEqual({ item: expect.stringMatching(/./), problem: expect.stringMatching(/\.$/), fix: expect.stringMatching(/[.?]$/) });
        expect(home !== null || problems.length > 0, `${name} ${steps.join('.')}`).toBe(true);
      }
    }
  }
});

test('points at the right line whichever character is lost', () => {
  const text = fixture('plain');
  const lines = text.split('\n');
  const isValid = (json: string): boolean => {
    try {
      return Boolean(JSON.parse(json));
    } catch {
      return false;
    }
  };
  let start = 0;
  for (const [index, line] of lines.entries()) {
    for (const [column, letter] of [...line].entries()) {
      const damaged = text.slice(0, start + column) + text.slice(start + column + 1);
      if (!'{}[],:"'.includes(letter) || isValid(damaged)) continue;
      const found = Number(/line (\d+)/.exec(checkHome(damaged).problems[0]!.problem)![1]);
      expect(found, `${letter} lost on line ${index + 1}`).toBeGreaterThanOrEqual(index + 1);
    }
    start += line.length + 1;
  }
});

test.each<[string, number, object, RegExp, RegExp]>([
  ['shuts to less than its open width', 0.6, { to: 0.5, stays: 'left', lets: 0.2 }, /60 cm wide when open and only 50 cm when shut/, /"to" in "closes" larger/],
  ['would need more cloth than it has', 0.3, { to: 1.5, stays: 'left', lets: 0.2 }, /cannot reach from 30 cm to 150 cm/, /"width" at least 0\.38, or use two/],
  ['does not say which side stays', 0.5, { to: 1, lets: 0.2 }, /In "closes": "stays" is missing/, /'left' or 'right'|"left" or "right"/],
])('a curtain that %s is explained', (_, width, closes, problem, fix) => {
  const item = { id: 'curtain', room: 'main', at: [2, 0.1], turn: 0, make: { kind: 'curtain', width, height: 2.4, material: 'plaster', rail: 'trim', closes } };
  const { problems } = checkHome(broken((home) => home.items.push(item)));
  expect(problems.map((one) => one.problem).join()).toMatch(problem);
  expect(problems.map((one) => one.fix).join()).toMatch(fix);
});

test('a gap under a door can be 3 to 30 mm high', () => {
  const problemsWith = (gap: number) => checkHome(broken((home) => (home.openings.find((opening: Loose) => opening['kind'] === 'door').gap = gap))).problems;
  expect(problemsWith(0.012)).toEqual([]);
  expect(problemsWith(0.2)[0]!.problem).toMatch(/gap/);
});
