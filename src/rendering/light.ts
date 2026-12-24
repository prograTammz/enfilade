import * as THREE from 'three/webgpu';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';
import { DAYLIGHT, DAYLIGHT_PROBES, LIGHT_FILE, readLight } from './light-file.ts';
import { findLightKey } from './light-key.ts';
import type { LoadFile } from './pictures.ts';

export interface SavedLight {
  readonly surfaces: Uint32Array<ArrayBuffer>;
  readonly probes: Uint32Array<ArrayBuffer>;
}

const readBytes = async (file: Promise<Blob>): Promise<Uint8Array> => new Uint8Array(await (await file).arrayBuffer());

export async function loadLight(home: Home, load: LoadFile): Promise<SavedLight | null> {
  const [file, picture] = await Promise.all([readBytes(load(LIGHT_FILE)).then(readLight).catch(() => null), home.sky && readBytes(load(home.sky.picture))]);
  if (!file || file.size !== LIGHT_SIZE || file.key !== findLightKey(home, picture)) return null;
  const find = (wanted: string): Uint32Array<ArrayBuffer> => file.layers.find(({ name }) => name === wanted)!.texels;
  return { surfaces: find(DAYLIGHT), probes: find(DAYLIGHT_PROBES) };
}

export function createLightMap(texels: Uint32Array<ArrayBuffer>): THREE.Texture {
  const map = new THREE.DataTexture(texels, LIGHT_SIZE, LIGHT_SIZE, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
