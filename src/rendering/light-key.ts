import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { PLASTER, TRIM, type Home } from '../scene-contract/home.ts';
import type { LightPart } from './light-parts.ts';

const METHOD = 12;
const START_OF_MODEL = 65536;
const ALWAYS_THERE = [PLASTER, TRIM, 'door'];

function mix(bytes: Uint8Array, seed: number): number {
  let hash = 0x811c9dc5 ^ seed;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash ^ (hash >>> 15)) >>> 0;
}

const fingerprint = (bytes: Uint8Array): string => [0, 0x5bd1e995].map((seed) => mix(bytes, seed).toString(16).padStart(8, '0')).join('');

const sortNames = (entry: object): readonly (readonly [string, unknown])[] =>
  Object.entries(entry).map(([name, value]) => [name, value && typeof value === 'object' && !Array.isArray(value) ? sortNames(value) : value] as const).toSorted(([a], [b]) => a.localeCompare(b));

function describePart(part: LightPart, hasLamps: boolean, picture: Uint8Array | null): readonly unknown[] {
  if ('groups' in part) return part.groups.map(({ lamps }) => lamps.map(({ id: _id, lumens: _lumens, kelvin: _kelvin, switch: _switch, ...place }) => sortNames(place)));
  const { sun, sky } = part.time;
  return [hasLamps, sun && [sun.compass, sun.height], sky && [sky.sunAt], picture && fingerprint(picture)];
}

export function findLightKey({ rooms, openings, items, materials, lamps }: Home, part: LightPart, picture: Uint8Array | null, models: ReadonlyMap<string, Uint8Array>): string {
  const inUse = new Set([...ALWAYS_THERE, ...rooms.flatMap(({ floor, walls, ceiling, skirting }) => [floor, walls, ceiling, skirting?.material]), ...openings.flatMap((opening) => (opening.kind === 'window' ? opening.frame?.material : opening.casing?.material)), ...items.flatMap(({ make }) => Object.values(make ?? {}))]);
  const colours = materials.filter(({ id }) => inUse.has(id)).map(({ id, colour, metal }) => [id, colour.toLowerCase(), metal ?? false]);
  const shapes = [...models].toSorted(([a], [b]) => a.localeCompare(b)).map(([name, file]) => [name, file.length, fingerprint(file.subarray(0, START_OF_MODEL))]);
  const parts = [METHOD, LIGHT_SIZE, rooms.map(sortNames), openings.map((opening) => sortNames(opening).filter(([name]) => name !== 'gap')), items.map((item) => sortNames(item.make?.kind === 'curtain' && item.make.closes ? { ...item, make: { ...item.make, closes: { ...item.make.closes, lets: 0 } } } : item)), shapes, colours, describePart(part, lamps.length > 0, picture)];
  return fingerprint(new TextEncoder().encode(JSON.stringify(parts)));
}
