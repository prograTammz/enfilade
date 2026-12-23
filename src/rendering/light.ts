import * as THREE from 'three/webgpu';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import type { Home } from '../scene-contract/home.ts';
import { LIGHT_FILE, readLight, type LightLayer } from './light-file.ts';
import { findLightKey } from './light-key.ts';
import type { LoadFile } from './pictures.ts';

const readBytes = async (file: Promise<Blob>): Promise<Uint8Array> => new Uint8Array(await (await file).arrayBuffer());

export async function loadLight(home: Home, load: LoadFile): Promise<readonly LightLayer[] | null> {
  const [file, picture] = await Promise.all([readBytes(load(LIGHT_FILE)).then(readLight).catch(() => null), home.sky && readBytes(load(home.sky.picture))]);
  return file && file.size === LIGHT_SIZE && file.key === findLightKey(home, picture) ? file.layers : null;
}

export function createLightMap({ texels }: LightLayer): THREE.Texture {
  const map = new THREE.DataTexture(texels, LIGHT_SIZE, LIGHT_SIZE, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
