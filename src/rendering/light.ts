import * as THREE from 'three/webgpu';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
import { LIGHT_FILE, readLight, type LightLayer } from './light-file.ts';
import { findLightKey } from './light-key.ts';
import type { LoadFile } from './pictures.ts';

export interface LightPair {
  readonly surfaces: Uint32Array<ArrayBuffer>;
  readonly probes: Uint32Array<ArrayBuffer>;
  readonly items: Uint32Array<ArrayBuffer>;
}

export interface SavedLight {
  readonly daylight: readonly LightPair[];
  readonly even: LightPair | null;
}

const EVEN = 'even';
const PARTS = 3;

export function listLayers({ daylight, even }: SavedLight): readonly LightLayer[] {
  const named: readonly (readonly [string, LightPair])[] = [...daylight.map((pair, index) => [`daylight-${index}`, pair] as const), ...(even ? [[EVEN, even] as const] : [])];
  return named.flatMap(([name, { surfaces, probes, items }]) => [{ name, texels: surfaces }, { name: `${name}-probes`, texels: probes }, { name: `${name}-items`, texels: items }]);
}

function pairLayers(layers: readonly LightLayer[]): SavedLight {
  const pairs = Array.from({ length: layers.length / PARTS }, (_, index): LightPair => ({ surfaces: layers[index * PARTS]!.texels, probes: layers[index * PARTS + 1]!.texels, items: layers[index * PARTS + 2]!.texels }));
  return layers.some(({ name }) => name === EVEN) ? { daylight: pairs.slice(0, -1), even: pairs.at(-1)! } : { daylight: pairs, even: null };
}

const readBytes = async (file: Promise<Blob>): Promise<Uint8Array> => new Uint8Array(await (await file).arrayBuffer());

export async function loadLight(home: Home, time: Daytime, load: LoadFile, models: ReadonlyMap<string, Uint8Array>): Promise<SavedLight | null> {
  const [file, picture] = await Promise.all([readBytes(load(LIGHT_FILE)).then(readLight).catch(() => null), time.sky && readBytes(load(time.sky.picture))]);
  if (!file || file.size !== LIGHT_SIZE || file.key !== findLightKey(home, time, picture, models)) return null;
  return pairLayers(file.layers);
}

export function createLightMap(texels: Uint32Array<ArrayBuffer>): THREE.Texture {
  const map = new THREE.DataTexture(texels, LIGHT_SIZE, LIGHT_SIZE, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
