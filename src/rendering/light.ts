import * as THREE from 'three/webgpu';
import { int, texture, uv } from 'three/tsl';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';
import { readLight, type LightLayer } from './light-file.ts';
import { findLightKey } from './light-key.ts';
import { listLightParts, type LightPart } from './light-parts.ts';
import type { LoadFile } from './pictures.ts';

export interface LightPair {
  readonly surfaces: Uint32Array<ArrayBuffer>;
  readonly probes: Uint32Array<ArrayBuffer>;
  readonly items: Uint32Array<ArrayBuffer>;
}

export interface Daylight {
  readonly daylight: readonly LightPair[];
  readonly shut: readonly LightPair[];
}

export interface SavedLight {
  readonly byTime: ReadonlyMap<string, Daylight>;
  readonly lamps: readonly LightPair[];
  readonly even: LightPair | null;
}

export type LightKind = 'daylight' | 'shut' | 'lamps' | 'even';
export type BakedLayer = readonly [kind: LightKind, pair: LightPair];

const PARTS = 3;

export function listLayers(baked: readonly BakedLayer[]): readonly LightLayer[] {
  return baked.flatMap(([kind, { surfaces, probes, items }]) => [{ name: kind, texels: surfaces }, { name: `${kind}-probes`, texels: probes, isExact: true }, { name: `${kind}-items`, texels: items }]);
}

type FindKind = (kind: LightKind) => readonly LightPair[];

function pairLayers(layers: readonly LightLayer[]): FindKind {
  const pairs = Array.from({ length: layers.length / PARTS }, (_, index) => ({ kind: layers[index * PARTS]!.name, surfaces: layers[index * PARTS]!.texels, probes: layers[index * PARTS + 1]!.texels, items: layers[index * PARTS + 2]!.texels }));
  return (wanted) => pairs.filter(({ kind }) => kind === wanted);
}

const readBytes = async (file: Promise<Blob>): Promise<Uint8Array> => new Uint8Array(await (await file).arrayBuffer());

async function loadPart(home: Home, part: LightPart, load: LoadFile, models: ReadonlyMap<string, Uint8Array>): Promise<readonly LightLayer[] | null> {
  const sky = 'time' in part && part.time.sky;
  const [file, picture] = await Promise.all([readBytes(load(part.file)).then(readLight).catch(() => null), sky ? readBytes(load(sky.picture)) : null]);
  return file && file.size === LIGHT_SIZE && file.key === findLightKey(home, part, picture, models) ? file.layers : null;
}

export async function loadLight(home: Home, load: LoadFile, models: ReadonlyMap<string, Uint8Array>): Promise<SavedLight | null> {
  const parts = await Promise.all(listLightParts(home).map(async (part) => ({ part, layers: await loadPart(home, part, load, models) })));
  const known = parts.flatMap(({ part, layers }) => (layers ? [{ part, ofKind: pairLayers(layers) }] : []));
  if (known.length < parts.length) return null;
  return {
    byTime: new Map(known.flatMap(({ part, ofKind }) => ('time' in part ? [[part.time.id, { daylight: ofKind('daylight'), shut: ofKind('shut') }] as const] : []))),
    lamps: known.flatMap(({ ofKind }) => ofKind('lamps')),
    even: known.flatMap(({ ofKind }) => ofKind('even'))[0] ?? null,
  };
}

export function createLightMaps(layers: readonly Uint32Array[]): readonly THREE.Node<'vec3'>[] {
  const each = LIGHT_SIZE * LIGHT_SIZE;
  const texels = new Uint32Array(each * layers.length);
  layers.forEach((layer, index) => texels.set(layer, index * each));
  const map = new THREE.DataArrayTexture(texels, LIGHT_SIZE, LIGHT_SIZE, layers.length);
  Object.assign(map, { format: THREE.RGBFormat, type: THREE.UnsignedInt5999Type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  return layers.map((_, index) => texture(map, uv(1)).depth(int(index)).level(int(0)).rgb as THREE.Node<'vec3'>);
}
