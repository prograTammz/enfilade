import * as THREE from 'three/webgpu';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
import { readLight, type LightLayer } from './light-file.ts';
import { findLightKey } from './light-key.ts';
import { listLightParts, type LightPart } from './light-parts.ts';
import type { LoadFile } from './pictures.ts';

export interface LightPair {
  readonly surfaces: Uint32Array<ArrayBuffer>;
  readonly probes: Uint32Array<ArrayBuffer>;
  readonly items: Uint32Array<ArrayBuffer>;
}

export interface SavedLight {
  readonly daylight: readonly LightPair[];
  readonly lamps: readonly LightPair[];
  readonly even: LightPair | null;
}

export type LightKind = 'daylight' | 'lamps' | 'even';
export type BakedLayer = readonly [kind: LightKind, pair: LightPair];

const PARTS = 3;

export function listLayers(baked: readonly BakedLayer[]): readonly LightLayer[] {
  return baked.flatMap(([kind, { surfaces, probes, items }]) => [{ name: kind, texels: surfaces }, { name: `${kind}-probes`, texels: probes, isExact: true }, { name: `${kind}-items`, texels: items }]);
}

function pairLayers(layers: readonly LightLayer[]): SavedLight {
  const pairs = Array.from({ length: layers.length / PARTS }, (_, index) => ({ kind: layers[index * PARTS]!.name, surfaces: layers[index * PARTS]!.texels, probes: layers[index * PARTS + 1]!.texels, items: layers[index * PARTS + 2]!.texels }));
  const ofKind = (wanted: LightKind): readonly LightPair[] => pairs.filter(({ kind }) => kind === wanted);
  return { daylight: ofKind('daylight'), lamps: ofKind('lamps'), even: ofKind('even')[0] ?? null };
}

const readBytes = async (file: Promise<Blob>): Promise<Uint8Array> => new Uint8Array(await (await file).arrayBuffer());

async function loadPart(home: Home, part: LightPart, load: LoadFile, models: ReadonlyMap<string, Uint8Array>): Promise<readonly LightLayer[] | null> {
  const sky = 'time' in part && part.time.sky;
  const [file, picture] = await Promise.all([readBytes(load(part.file)).then(readLight).catch(() => null), sky ? readBytes(load(sky.picture)) : null]);
  return file && file.size === LIGHT_SIZE && file.key === findLightKey(home, part, picture, models) ? file.layers : null;
}

export async function loadLight(home: Home, time: Daytime, load: LoadFile, models: ReadonlyMap<string, Uint8Array>): Promise<SavedLight | null> {
  const parts = await Promise.all(listLightParts(home, [time]).map((part) => loadPart(home, part, load, models)));
  return parts.every((layers) => layers !== null) ? pairLayers(parts.flat()) : null;
}

export function createLightMap(texels: Uint32Array<ArrayBuffer>): THREE.Texture {
  const map = new THREE.DataTexture(texels, LIGHT_SIZE, LIGHT_SIZE, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
