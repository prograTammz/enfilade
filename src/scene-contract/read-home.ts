import { USUAL_SUN, USUAL_TIME, type Basin, type Board, type BoardHole, type BookPile, type Books, type Cabinets, type CabinetUnit, type Casing, type Closing, type Curtain, type Fittings, type FloorLamp, type FrontStyle, type GlassTable, type Mirror, type Door, type Home, type Item, type Lamp, type Made, type Material, type Opening, type Passage, type Point, type Problem, type Room, type Rug, type Shower, type ShowerScreen, type Skirting, type Sky, type Sun, type Tap, type Texture, type Throw, type Tiles, type Time, type Toilet, type Window, type WindowFrame } from './home.ts';
import { findCabinetProblems } from './cabinets.ts';
import { findSimilar } from './names.ts';

interface Reader<T> {
  readonly wanted: string;
  readonly accepts: (value: unknown) => value is T;
  readonly isOptional?: true;
  readonly inside?: Readonly<Record<string, Reader<unknown>>>;
}

type Fields<T> = { readonly [Name in keyof T]-?: Reader<T[Name]> };

type Loose = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

const optional = <T>(needed: Reader<T>): Reader<T> => ({ ...needed, isOptional: true });

const reader = <T>(wanted: string, accepts: (value: unknown) => boolean): Reader<T> => ({ wanted, accepts: accepts as Reader<T>['accepts'] });

const isNumber = (value: unknown, least: number, most: number): boolean => typeof value === 'number' && value >= least && value <= most;
const isColour = (value: unknown): boolean => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const isPoint = (value: unknown): boolean => Array.isArray(value) && value.length === 2 && value.every((part) => isNumber(part, -500, 500));

const metres = (least: number, most: number): Reader<number> => reader(`a number of metres between ${least} and ${most}`, (value) => isNumber(value, least, most));
const exactly = <T extends string | number>(value: T): Reader<T> => reader(JSON.stringify(value), (given) => given === value);

const oneOf = <T extends string>(meaning: string, ...values: readonly T[]): Reader<T> => reader(`${values.map((value) => `"${value}"`).join(' or ')}, ${meaning}`, (given) => values.includes(given as T));

const id = reader<string>('a short name in small letters, numbers and dashes, such as "west-window"', (value) => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value));
const name = reader<string>('a name in letters, numbers, dashes and underscores', (value) => typeof value === 'string' && /^\w[\w-]*$/.test(value));
const material = reader<string>('the "id" of one of the "materials"', (value) => id.accepts(value));
const isWhole = (least: number, most: number) => (value: unknown): boolean => Number.isInteger(value) && isNumber(value, least, most);
const objectOrNull = <T>(meaning: string, example: string, fields: Fields<T>): Reader<T | null> => ({
  ...optional(reader<T | null>(`null for no ${meaning}, or an object such as ${example}`, (value) => value === null || isObject(value))),
  inside: fields as unknown as Readonly<Record<string, Reader<unknown>>>,
});
const point = reader<Point>('a place in metres, such as [3.1, 2.4]', isPoint);

const FITTINGS: Fields<Fittings> = { material: optional(material) };
const SKIRTING: Fields<Skirting> = { height: optional(metres(0.02, 0.4)), material: optional(material) };
const CASING: Fields<Casing> = { width: optional(metres(0.02, 0.3)), material: optional(material) };
const FRAME: Fields<WindowFrame> = { panes: optional(reader('a whole number of panes side by side between 1 and 12', isWhole(1, 12))), material: optional(material) };

const ROOM: Fields<Room> = {
  id,
  outline: reader('a list of at least 3 corners in metres, such as [[0, 0], [5, 0], [5, 4], [0, 4]]', (value) => Array.isArray(value) && value.length >= 3 && value.every(isPoint)),
  height: metres(1.8, 20),
  floor: material,
  walls: optional(material),
  ceiling: optional(material),
  skirting: objectOrNull('skirting boards', '{ "height": 0.08, "material": "trim" }', SKIRTING),
  fittings: objectOrNull('sockets and switches', '{ "material": "trim" }', FITTINGS),
};

const CUT = {
  id,
  wall: reader<readonly [string, number]>('a room and one of its sides, such as ["living", 0]', (value) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1])),
  at: metres(0, 500),
};
const casing = objectOrNull('casing', '{ "width": 0.07, "material": "trim" }', CASING);
const WINDOW: Fields<Window> = { ...CUT, kind: exactly('window'), width: metres(0.1, 20), height: metres(0.1, 20), sill: metres(0, 20), frame: objectOrNull('window frame', '{ "panes": 2, "material": "trim" }', FRAME) };
const DOOR: Fields<Door> = {
  ...CUT,
  kind: exactly('door'),
  width: metres(0.6, 1.6),
  height: metres(1.8, 20),
  hinge: oneOf('the end of the opening that holds the hinges, along the side', 'start', 'end'),
  swing: oneOf('into the room named in "wall" or out of it', 'in', 'out'),
  gap: optional(metres(0.003, 0.03)),
  casing,
};
const PASSAGE: Fields<Passage> = { ...CUT, kind: exactly('passage'), width: metres(0.6, 20), height: metres(1.8, 20), casing };
const OPENINGS = { window: WINDOW, door: DOOR, passage: PASSAGE };

const isKind = (value: unknown): value is Opening['kind'] => typeof value === 'string' && Object.hasOwn(OPENINGS, value);
const KIND = { kind: reader<Opening['kind']>('"window", "door" or "passage"', isKind) };

const thing = <T = Loose>(meaning: string, example: string): Reader<T> => reader(`an object that describes the ${meaning}, such as ${example}`, (value) => isObject(value));

const RUG: Fields<Rug> = { kind: exactly('rug'), width: metres(0.3, 20), depth: metres(0.3, 20), thickness: metres(0.004, 0.06), material };
const THROW: Fields<Throw> = { kind: exactly('throw'), width: metres(0.3, 3), depth: metres(0.3, 3), material };
const CLOSING: Fields<Closing> = { to: metres(0.3, 10), stays: oneOf('the side where the cloth is gathered, seen from inside the room', 'left', 'right'), lets: reader('the share of light the shut cloth lets through, between 0 for none and 0.9', (value) => isNumber(value, 0, 0.9)) };
const CURTAIN: Fields<Curtain> = { kind: exactly('curtain'), width: metres(0.2, 10), height: metres(0.3, 10), material, rail: material, closes: { ...optional(thing<Closing>('way the curtain closes', '{ "to": 1, "stays": "left", "lets": 0.25 }')), inside: CLOSING as unknown as Readonly<Record<string, Reader<unknown>>> } };
const colours = optional(reader<readonly string[]>('a list of colours for the covers, such as ["#6e2a26", "#27405e"]', (value) => Array.isArray(value) && value.length > 0 && value.every(isColour)));
const BOOKS: Fields<Books> = { kind: exactly('books'), width: metres(0.15, 10), depth: metres(0.11, 0.4), material, paper: material, colours };
const BOOK_PILE: Fields<BookPile> = { kind: exactly('book-pile'), count: reader('a whole number of books between 1 and 12', isWhole(1, 12)), material, paper: material, colours };
const BASIN: Fields<Basin> = { kind: exactly('basin'), width: metres(0.35, 1.6), depth: metres(0.3, 0.7), tall: metres(0.13, 1), material, cabinet: material, metal: material };
const TAP: Fields<Tap> = { kind: exactly('tap'), tall: metres(0.12, 0.4), reach: metres(0.09, 0.25), material };
const TOILET: Fields<Toilet> = { kind: exactly('toilet'), width: metres(0.33, 0.45), depth: metres(0.55, 0.8), tall: metres(0.7, 1.1), material, metal: material };
const SHOWER: Fields<Shower> = { kind: exactly('shower'), tall: metres(0.6, 1.6), reach: metres(0.25, 0.6), material };
const SHOWER_SCREEN: Fields<ShowerScreen> = { kind: exactly('shower-screen'), width: metres(0.3, 2), tall: metres(1, 3), material, metal: material };
const GLASS_TABLE: Fields<GlassTable> = { kind: exactly('glass-table'), width: metres(0.3, 3), depth: metres(0.3, 1.5), tall: metres(0.25, 0.8), material, frame: material };
const FLOOR_LAMP: Fields<FloorLamp> = { kind: exactly('floor-lamp'), tall: metres(0.8, 2.2), wide: metres(0.2, 0.7), material, shade: material };
const MIRROR: Fields<Mirror> = { kind: exactly('mirror'), width: metres(0.2, 3), tall: metres(0.2, 3), material, frame: material };
const listOf = <T>(meaning: string, example: string): Reader<readonly T[]> => reader(`a list of at least one ${meaning}, such as ${example}`, (value) => Array.isArray(value) && value.length > 0 && value.every(isObject));
const STYLE = oneOf<FrontStyle>('the look of the fronts', 'flat', 'framed', 'slatted');
const UNIT: Fields<CabinetUnit> = {
  width: metres(0.1, 1.5),
  doors: optional(reader('1 or 2', isWhole(1, 2))),
  hinge: optional(oneOf('the side of the hinges of a single door, seen from the front', 'left', 'right')),
  drawers: optional(reader<readonly number[]>('a list of heights in metres from the top drawer down, such as [0.2, 0.28, 0.28]', (value) => Array.isArray(value) && value.length > 0 && value.every((part) => isNumber(part, 0.08, 1)))),
  opens: optional(oneOf('the way the whole front opens', 'out', 'down')),
  gap: optional(reader('true to leave room for an appliance, or false', (value) => typeof value === 'boolean')),
  style: optional(STYLE),
  shelves: optional(reader('a whole number of shelves between 0 and 8', isWhole(0, 8))),
};
const CABINETS: Fields<Cabinets> = { kind: exactly('cabinets'), depth: metres(0.15, 1), tall: metres(0.1, 4), foot: optional(metres(0.03, 0.3)), style: STYLE, material, panel: optional(material), inside: material, handle: material, plinth: optional(material), units: listOf<CabinetUnit>('cabinet from left to right', '[{ "width": 0.6, "doors": 1, "hinge": "left" }, { "width": 0.8, "drawers": [0.2, 0.28, 0.28] }]') };
const HOLE: Fields<BoardHole> = { at: point, width: metres(0.02, 5), depth: metres(0.02, 5) };
const BOARD: Fields<Board> = { kind: exactly('board'), width: metres(0.005, 10), depth: metres(0.005, 5), tall: metres(0.005, 5), material, holes: optional(listOf<BoardHole>('hole', '[{ "at": [0, 0], "width": 0.6, "depth": 0.4 }], measured from the middle of the board')) };
const MAKES = { rug: RUG, throw: THROW, curtain: CURTAIN, books: BOOKS, 'book-pile': BOOK_PILE, basin: BASIN, tap: TAP, toilet: TOILET, shower: SHOWER, 'shower-screen': SHOWER_SCREEN, 'glass-table': GLASS_TABLE, 'floor-lamp': FLOOR_LAMP, mirror: MIRROR, cabinets: CABINETS, board: BOARD };
const isMade = (value: unknown): value is Made['kind'] => typeof value === 'string' && Object.hasOwn(MAKES, value);
const MAKE = { kind: reader<Made['kind']>(`one of ${Object.keys(MAKES).map((kind) => `"${kind}"`).join(', ')}`, isMade) };

const ITEM: Fields<Item> = {
  id,
  model: optional(name),
  make: optional(thing<Made>('thing to make', '{ "kind": "rug", "width": 2.4, "depth": 1.7, "thickness": 0.02, "material": "wool" }')),
  room: id,
  at: point,
  turn: reader('a number of degrees between -360 and 360', (value) => isNumber(value, -360, 360)),
  on: optional(id),
  height: optional(metres(0, 20)),
};

const TEXTURE_EXAMPLE = '{ "folder": "textures/oak", "covers": 2 }, where "covers" is how many metres one picture covers';
const isPath = (value: unknown, ending: string): boolean => typeof value === 'string' && value.endsWith(ending) && /^[\w-]+(\/[\w-]+)*$/.test(value.slice(0, value.length - ending.length));

const MOST_STRETCH = 4;
const TILES: Fields<Tiles> = { across: metres(0.02, 5), up: metres(0.02, 5), joint: metres(0.0005, 0.02) };
const MATERIAL: Fields<Material> = {
  id,
  colour: reader('the average colour, such as "#b08a5e"', isColour),
  roughness: reader('a number between 0 for a mirror and 1 for chalk', (value) => isNumber(value, 0, 1)),
  metal: optional(reader('true for bare metal and mirrors, or false', (value) => typeof value === 'boolean')),
  texture: optional(reader<Texture>(TEXTURE_EXAMPLE, (value) => isObject(value) && Object.keys(value).length === 2 && isPath(value['folder'], '') && isNumber(value['covers'], 0.01, 100))),
  wear: optional(reader('a number between 0 for brand-new and 1 for worn', (value) => isNumber(value, 0, 1))),
  tiles: { ...optional(thing<Tiles>('size of the tiles', '{ "across": 1.2, "up": 0.6, "joint": 0.002 }')), inside: TILES as unknown as Readonly<Record<string, Reader<unknown>>> },
};

const degrees = (meaning: string, least: number, most: number): Reader<number> => reader(`a number of degrees between ${least} and ${most}, ${meaning}`, (value) => isNumber(value, least, most));
const SUN: Fields<Sun> = {
  compass: degrees('where the sun stands: 0 is towards smaller z, 90 towards larger x, 180 towards larger z, 270 towards smaller x', 0, 360),
  height: degrees('how high the sun stands above the horizon', 1, 90),
};
const SKY: Fields<Sky> = {
  picture: reader('a picture of the whole surroundings in the home folder, such as "sky/park.webp"', (value) => isPath(value, '.webp')),
  sunAt: degrees('where the sun is in the picture, counted from its left edge', 0, 360),
};

const TIME: Fields<Time> = {
  id,
  sun: objectOrNull('sun', '{ "compass": 270, "height": 20 }', SUN),
  sky: objectOrNull('picture of the sky', '{ "picture": "sky/park.webp", "sunAt": 180 }', SKY),
  on: optional(reader<readonly string[]>('a list of the switches that are on, such as ["reading"]', (value) => Array.isArray(value) && value.every((name) => id.accepts(name)))),
};
const LAMP: Fields<Lamp> = {
  id,
  item: optional(id),
  room: optional(id),
  at: optional(point),
  height: optional(metres(0, 20)),
  lumens: reader('the light it gives in lumens between 1 and 50000. A reading lamp gives about 800', (value) => isNumber(value, 1, 50000)),
  kelvin: reader('the colour of its light in kelvin between 1500 and 12000: 2700 is warm, 4000 neutral, 6500 cold', (value) => isNumber(value, 1500, 12000)),
  switch: optional(id),
  length: optional(metres(0.05, 10)),
  turn: optional(degrees('the way a strip of light runs, clockwise from above', -360, 360)),
  beam: optional(degrees('how wide the beam of a spot is', 10, 120)),
};

const list = reader<readonly unknown[]>('a list', Array.isArray);
const HOME = { format: exactly(1), rooms: reader<readonly unknown[]>('a list of at least one room', (value) => Array.isArray(value) && value.length > 0), openings: list, items: list, materials: optional(list), times: optional(reader<readonly unknown[]>('a list of at least one time of day, such as [{ "id": "night", "sun": null, "sky": null }]', (value) => Array.isArray(value) && value.length > 0)), lamps: optional(list), sun: optional(thing('sun', '{ "compass": 270, "height": 20 }')), sky: optional(reader('null for a plain sky, or an object such as { "picture": "sky/park.webp", "sunAt": 180 }', (value) => value === null || isObject(value))) };

function show(value: unknown): string {
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

function findFieldProblems(item: string, value: Loose, fields: Readonly<Record<string, Reader<unknown>>>): readonly Problem[] {
  const known = Object.keys(fields);
  const problems: Problem[] = [];
  const explained = new Set<string>();
  for (const field of Object.keys(value).filter((given) => !known.includes(given))) {
    const similar = findSimilar(field, known);
    if (similar) explained.add(similar);
    const fix = similar ? `Did you mean "${similar}"? Rename it, or remove it.` : `Remove it. The known names are: ${known.join(', ')}.`;
    problems.push({ item, problem: `"${field}" is not known here.`, fix });
  }
  for (const [field, { wanted, accepts, isOptional, inside }] of Object.entries(fields)) {
    const given = value[field];
    if (!(field in value)) {
      if (!isOptional && !explained.has(field)) problems.push({ item, problem: `"${field}" is missing.`, fix: `Add "${field}": ${wanted}.` });
    } else if (!accepts(given)) {
      problems.push({ item, problem: `"${field}" is ${show(given)}.`, fix: `Use ${wanted}.` });
    } else if (inside && isObject(given)) {
      problems.push(...findFieldProblems(item, given, inside).map(({ problem, fix }) => ({ item, problem: `In "${field}": ${problem}`, fix })));
    }
  }
  return problems;
}

function findOpeningProblems(item: string, entry: Loose): readonly Problem[] {
  const { kind } = entry;
  if (isKind(kind)) return findFieldProblems(item, entry, OPENINGS[kind]);
  return findFieldProblems(item, kind === undefined ? {} : { kind }, KIND);
}

function findClosingProblems(item: string, { width, closes }: Curtain): readonly Problem[] {
  const inCentimetres = (length: number): string => `${Math.round(length * 100)} cm`;
  if (!closes) return [];
  if (closes.to <= width) return [{ item, problem: `It is ${inCentimetres(width)} wide when open and only ${inCentimetres(closes.to)} when shut.`, fix: 'Make "to" in "closes" larger than "width", or "width" smaller.' }];
  if (closes.to > width * MOST_STRETCH) return [{ item, problem: `Its cloth cannot reach from ${inCentimetres(width)} to ${inCentimetres(closes.to)}.`, fix: `Make "width" at least ${Math.ceil((closes.to / MOST_STRETCH) * 100) / 100}, or use two curtains.` }];
  return [];
}

function findPartProblems(item: string, make: Made): readonly Problem[] {
  const readEach = (name: string, entries: readonly object[], fields: Readonly<Record<string, Reader<unknown>>>): readonly Problem[] =>
    entries.flatMap((entry, index) => findFieldProblems(item, entry as Loose, fields).map(({ problem, fix }) => ({ item, problem: `In "${name}", number ${index + 1}: ${problem}`, fix })));
  if (make.kind === 'curtain') return findClosingProblems(item, make);
  if (make.kind === 'board') return readEach('holes', make.holes ?? [], HOLE);
  if (make.kind !== 'cabinets') return [];
  const broken = readEach('units', make.units, UNIT);
  return broken.length > 0 ? broken : findCabinetProblems(item, make);
}

function findItemProblems(item: string, entry: Loose): readonly Problem[] {
  const { model, make } = entry;
  const problems = findFieldProblems(item, entry, ITEM);
  if (model === undefined && make === undefined) return [...problems, { item, problem: '"model" is missing.', fix: 'Add "model": the name of a file in models/ without its ending, or "make": what Enfilade should make itself.' }];
  if (model !== undefined && make !== undefined) return [...problems, { item, problem: 'It has both "model" and "make".', fix: 'Keep one of them.' }];
  if (!isObject(make)) return problems;
  const { kind } = make;
  const found = isMade(kind) ? findFieldProblems(item, make, MAKES[kind]) : findFieldProblems(item, kind === undefined ? {} : { kind }, MAKE);
  const parts = isMade(kind) && found.length === 0 ? findPartProblems(item, make as unknown as Made) : [];
  const isAdrift = (kind === 'throw' || kind === 'books') && entry['on'] === undefined;
  const adrift = isAdrift ? [{ item, problem: `It is not on anything, but its shape depends on what is below it.`, fix: kind === 'books' ? 'Add "on": the "id" of the shelf to fill, with the same "at" and "turn".' : 'Add "on": the "id" of the item it lies on.' }] : [];
  return [...problems, ...[...found, ...parts].map(({ problem, fix }) => ({ item, problem: `In "make": ${problem}`, fix })), ...adrift];
}

export interface ReadHome {
  readonly home: Home;
  readonly problems: readonly Problem[];
  readonly brokenIds: ReadonlySet<string>;
}

export function readHome(value: unknown): ReadHome {
  const problems: Problem[] = [];
  const brokenIds = new Set<string>();
  if (!isObject(value)) problems.push({ item: 'home', problem: 'The file does not hold a home.', fix: 'Start with { "format": 1, "rooms": [...], "openings": [...], "items": [...] }.' });
  else problems.push(...findFieldProblems('home', value, HOME));

  function readOne<T>(field: 'sun' | 'sky', fields: Fields<T>): T | null {
    const entry = isObject(value) ? value[field] : undefined;
    if (!isObject(entry)) return null;
    const found = findFieldProblems(field, entry, fields);
    problems.push(...found);
    return found.length === 0 ? (entry as T) : null;
  }

  function readAll<T>(field: 'rooms' | 'openings' | 'items' | 'materials' | 'times' | 'lamps', findEntryProblems: (item: string, entry: Loose) => readonly Problem[]): readonly T[] {
    const entries: readonly unknown[] = isObject(value) && Array.isArray(value[field]) ? value[field] : [];
    return entries.filter((entry, index): entry is T => {
      const place = `${field}[${index}]`;
      if (!isObject(entry)) {
        problems.push({ item: place, problem: `This is ${show(entry)}.`, fix: 'Use an object with names and values: { "id": ... }.' });
        return false;
      }
      const item = id.accepts(entry['id']) ? entry['id'] : place;
      const found = findEntryProblems(item, entry);
      problems.push(...found);
      if (found.length > 0) brokenIds.add(item);
      return found.length === 0;
    });
  }

  const once: Time = { id: USUAL_TIME, sun: readOne('sun', SUN) ?? USUAL_SUN, sky: readOne('sky', SKY) };
  if (isObject(value) && value['times'] !== undefined && (value['sun'] !== undefined || value['sky'] !== undefined)) problems.push({ item: 'home', problem: 'It has "times" and also its own "sun" or "sky".', fix: 'Move "sun" and "sky" into one of the "times".' });
  const times = readAll<Time>('times', (item, entry) => findFieldProblems(item, entry, TIME));

  const home: Home = {
    format: 1,
    rooms: readAll<Room>('rooms', (item, entry) => findFieldProblems(item, entry, ROOM)),
    openings: readAll<Opening>('openings', findOpeningProblems),
    items: readAll<Item>('items', findItemProblems),
    materials: readAll<Material>('materials', (item, entry) => findFieldProblems(item, entry, MATERIAL)),
    times: times.length > 0 ? times : [once],
    lamps: readAll<Lamp>('lamps', (item, entry) => findFieldProblems(item, entry, LAMP)),
  };
  return { home, problems, brokenIds };
}
