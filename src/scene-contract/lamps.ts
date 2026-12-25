import type { Home, Item, Lamp, Problem, Sky, Sun, Time } from './home.ts';
import { findSimilar, quoteAll } from './names.ts';
import { isInside } from './plan.ts';

export const switchOf = ({ id, switch: name }: Lamp): string => name ?? id;

export const switchesOf = ({ lamps }: Pick<Home, 'lamps'>): ReadonlyMap<string, readonly Lamp[]> => Map.groupBy(lamps, switchOf);

export interface LampGroup {
  readonly id: string;
  readonly switch: string;
  readonly lumens: number;
  readonly kelvin: number;
  readonly lamps: readonly Lamp[];
}

export function groupLamps(lamps: readonly Lamp[]): readonly LampGroup[] {
  const alike = Map.groupBy(lamps, (lamp) => [switchOf(lamp), lamp.lumens, lamp.kelvin].join('\n'));
  const parts = new Map<string, number>();
  return [...alike.values()].map((group) => {
    const { lumens, kelvin } = group[0]!;
    const name = switchOf(group[0]!);
    const part = parts.get(name) ?? 0;
    parts.set(name, part + 1);
    return { id: `${name}-${part}`, switch: name, lumens, kelvin, lamps: group };
  });
}

export interface Daytime {
  readonly id: string;
  readonly sun: Sun | null;
  readonly sky: Sky | null;
  readonly on: ReadonlySet<string>;
}

export function chooseTime(home: Pick<Home, 'times' | 'lamps'>, wanted?: string): Daytime {
  const { id, sun = null, sky = null, on }: Time = home.times.find((time) => time.id === wanted) ?? home.times[0]!;
  return { id, sun, sky, on: new Set(on ?? (sun ? [] : switchesOf(home).keys())) };
}

export const listTimes = (home: Pick<Home, 'times' | 'lamps'>): readonly Daytime[] => home.times.map(({ id }) => chooseTime(home, id));

const hasOwnBulb = ({ make }: Item): boolean => make?.kind === 'floor-lamp';

function describeUnknown(item: string, what: string, name: string, names: readonly string[]): Problem {
  const similar = findSimilar(name, names);
  const known = names.length > 0 ? `Use one of: ${quoteAll(names)}.` : 'Add it first.';
  return { item, problem: `There is no ${what} called "${name}".`, fix: similar ? `Did you mean "${similar}"?` : known };
}

export function findLampProblems({ rooms, items, lamps }: Home, isKnownBroken: (name: string) => boolean): readonly Problem[] {
  return lamps.flatMap((lamp): readonly Problem[] => {
    const { id, item: itemName, room: roomName, at, height, beam, length } = lamp;
    const problem = (found: string, fix: string): readonly Problem[] => [{ item: id, problem: found, fix }];
    if (beam !== undefined && length !== undefined) return problem('It has both "beam" and "length".', 'Keep "beam" for a spot, or "length" for a strip of light.');
    if (itemName !== undefined) {
      if (roomName !== undefined || at !== undefined) return problem('It belongs to an item, but also has its own "room" or "at".', 'Remove "room" and "at". The lamp goes where the item goes.');
      if (isKnownBroken(itemName)) return [];
      const item = items.find((one) => one.id === itemName);
      if (!item) return [describeUnknown(id, 'item', itemName, items.map((one) => one.id))];
      if (height === undefined && !hasOwnBulb(item)) return problem(`Nobody knows where the bulb of "${itemName}" is.`, 'Add "height": how many metres the bulb is above the foot of the item.');
      return [];
    }
    const missing = Object.entries({ room: roomName, at, height }).filter(([, value]) => value === undefined).map(([name]) => `"${name}"`);
    if (missing.length > 0) return problem(`It belongs to no item, and ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} missing.`, 'Add "item": the "id" of the item that holds it, or give "room", "at" and "height" yourself.');
    if (isKnownBroken(roomName!)) return [];
    const room = rooms.find((one) => one.id === roomName);
    if (!room) return [describeUnknown(id, 'room', roomName!, rooms.map((one) => one.id))];
    if (!isInside(at!, room.outline)) return problem(`It is outside "${room.id}".`, 'Change "at" or "room".');
    if (height! > room.height) return problem(`It hangs at ${height} m, but "${room.id}" is ${room.height} m high.`, `Set "height" to at most ${room.height}.`);
    return [];
  });
}

export function findTimeProblems(home: Home, isKnownBroken: (name: string) => boolean): readonly Problem[] {
  const names = [...switchesOf(home).keys()];
  const repeated = home.times.filter(({ id }, index) => home.times.findIndex((time) => time.id === id) !== index);
  return [
    ...repeated.map(({ id }): Problem => ({ item: id, problem: `The time "${id}" is described more than once.`, fix: 'Keep one of them, or give it another "id".' })),
    ...home.times.flatMap(({ id, on = [] }) => on.filter((name) => !names.includes(name) && !isKnownBroken(name)).map((name) => describeUnknown(id, 'switch', name, names))),
  ];
}
