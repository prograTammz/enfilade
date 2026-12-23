import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';

const METHOD = 2;

function mix(bytes: Uint8Array, seed: number): number {
  let hash = 0x811c9dc5 ^ seed;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash ^ (hash >>> 15)) >>> 0;
}

const fingerprint = (bytes: Uint8Array): string => [0, 0x5bd1e995].map((seed) => mix(bytes, seed).toString(16).padStart(8, '0')).join('');

export function findLightKey({ rooms, openings, materials, sun, sky }: Home, picture: Uint8Array | null): string {
  const colours = materials.map(({ id, colour }) => [id, colour.toLowerCase()]);
  const parts = [METHOD, LIGHT_SIZE, rooms.map(({ id, outline, height, floor, walls, ceiling }) => [id, outline, height, floor, walls, ceiling]), openings.map((opening) => Object.entries(opening).toSorted(([a], [b]) => a.localeCompare(b))), colours, [sun.compass, sun.height], sky && [sky.sunAt], picture && fingerprint(picture)];
  return fingerprint(new TextEncoder().encode(JSON.stringify(parts)));
}
