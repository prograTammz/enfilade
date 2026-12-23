import type { Door, Home, Item, Opening, Passage, Point, Problem, Room, Window } from './home.ts';
import { findSimilar } from './names.ts';

interface Reader<T> {
  readonly wanted: string;
  readonly accepts: (value: unknown) => value is T;
}

type Fields<T> = { readonly [Name in keyof T]-?: Reader<T[Name]> };

const reader = <T>(wanted: string, accepts: (value: unknown) => boolean): Reader<T> => ({ wanted, accepts: accepts as Reader<T>['accepts'] });

const isNumber = (value: unknown, least: number, most: number): boolean => typeof value === 'number' && value >= least && value <= most;
const isPoint = (value: unknown): boolean => Array.isArray(value) && value.length === 2 && value.every((part) => isNumber(part, -500, 500));

const metres = (least: number, most: number): Reader<number> => reader(`a number of metres between ${least} and ${most}`, (value) => isNumber(value, least, most));
const exactly = <T extends string | number>(value: T): Reader<T> => reader(JSON.stringify(value), (given) => given === value);

const oneOf = <T extends string>(meaning: string, ...values: readonly T[]): Reader<T> => reader(`${values.map((value) => `"${value}"`).join(' or ')}, ${meaning}`, (given) => values.includes(given as T));

const id = reader<string>('a short name in small letters, numbers and dashes, such as "west-window"', (value) => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value));
const name = reader<string>('a name in letters, numbers, dashes and underscores', (value) => typeof value === 'string' && /^\w[\w-]*$/.test(value));
const point = reader<Point>('a place in metres, such as [3.1, 2.4]', isPoint);

const ROOM: Fields<Room> = {
  id,
  outline: reader('a list of at least 3 corners in metres, such as [[0, 0], [5, 0], [5, 4], [0, 4]]', (value) => Array.isArray(value) && value.length >= 3 && value.every(isPoint)),
  height: metres(1.8, 20),
  floor: name,
};

const CUT = {
  id,
  wall: reader<readonly [string, number]>('a room and one of its sides, such as ["living", 0]', (value) => Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1])),
  at: metres(0, 500),
};
const WINDOW: Fields<Window> = { ...CUT, kind: exactly('window'), width: metres(0.1, 20), height: metres(0.1, 20), sill: metres(0, 20) };
const DOOR: Fields<Door> = {
  ...CUT,
  kind: exactly('door'),
  width: metres(0.6, 1.6),
  height: metres(1.8, 20),
  hinge: oneOf('the end of the opening that holds the hinges, along the side', 'start', 'end'),
  swing: oneOf('into the room named in "wall" or out of it', 'in', 'out'),
};
const PASSAGE: Fields<Passage> = { ...CUT, kind: exactly('passage'), width: metres(0.6, 20), height: metres(1.8, 20) };
const OPENINGS = { window: WINDOW, door: DOOR, passage: PASSAGE };

const isKind = (value: unknown): value is Opening['kind'] => typeof value === 'string' && Object.hasOwn(OPENINGS, value);
const KIND = { kind: reader<Opening['kind']>('"window", "door" or "passage"', isKind) };

const ITEM: Fields<Item> = {
  id,
  model: name,
  room: id,
  at: point,
  turn: reader('a number of degrees between -360 and 360', (value) => isNumber(value, -360, 360)),
};

const list = reader<readonly unknown[]>('a list', Array.isArray);
const HOME = { format: exactly(1), rooms: reader<readonly unknown[]>('a list of at least one room', (value) => Array.isArray(value) && value.length > 0), openings: list, items: list };

type Loose = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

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
  for (const [field, { wanted, accepts }] of Object.entries(fields)) {
    if (!(field in value)) {
      if (!explained.has(field)) problems.push({ item, problem: `"${field}" is missing.`, fix: `Add "${field}": ${wanted}.` });
    } else if (!accepts(value[field])) {
      problems.push({ item, problem: `"${field}" is ${show(value[field])}.`, fix: `Use ${wanted}.` });
    }
  }
  return problems;
}

function findOpeningProblems(item: string, entry: Loose): readonly Problem[] {
  const { kind } = entry;
  if (isKind(kind)) return findFieldProblems(item, entry, OPENINGS[kind]);
  return findFieldProblems(item, kind === undefined ? {} : { kind }, KIND);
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

  function readAll<T>(field: 'rooms' | 'openings' | 'items', findEntryProblems: (item: string, entry: Loose) => readonly Problem[]): readonly T[] {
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

  const home: Home = {
    format: 1,
    rooms: readAll<Room>('rooms', (item, entry) => findFieldProblems(item, entry, ROOM)),
    openings: readAll<Opening>('openings', findOpeningProblems),
    items: readAll<Item>('items', (item, entry) => findFieldProblems(item, entry, ITEM)),
  };
  return { home, problems, brokenIds };
}
