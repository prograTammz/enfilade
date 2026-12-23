import * as THREE from 'three/webgpu';
import { atan, float, int, positionWorldDirection, texture, vec2 } from 'three/tsl';
import type { Sky, Sun } from '../scene-contract/home.ts';
import { loadPicture, type LoadFile } from './pictures.ts';

const PLAIN_SKY = 0xbfd9ee;
const PLAIN_WIDTH = 64;
const BRIGHTNESS = 1.6;

async function loadSky(sky: Sky, load: LoadFile): Promise<THREE.Texture> {
  const picture = await loadPicture(load, sky.picture, 'colour');
  picture.generateMipmaps = false;
  picture.minFilter = THREE.LinearFilter;
  picture.anisotropy = 1;
  return picture;
}

function createPlainSky(): THREE.Texture {
  const colour = new THREE.Color(PLAIN_SKY).toArray().map(THREE.DataUtils.toHalfFloat);
  const texels = Uint16Array.from({ length: PLAIN_WIDTH * (PLAIN_WIDTH / 2) * 4 }, (_, index) => (index % 4 === 3 ? 1 : colour[index % 4]!));
  const picture = new THREE.DataTexture(texels, PLAIN_WIDTH, PLAIN_WIDTH / 2, THREE.RGBAFormat, THREE.HalfFloatType);
  picture.needsUpdate = true;
  return picture;
}

export async function lightWithSky(scene: THREE.Scene, sky: Sky | null, sun: Sun, load: LoadFile): Promise<void> {
  const picture = sky ? await loadSky(sky, load) : createPlainSky();
  picture.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = picture;
  scene.backgroundIntensity = BRIGHTNESS;
  scene.backgroundRotation.y = sky ? ((sky.sunAt - sun.compass) / 360 - 0.25) * Math.PI * 2 : 0;
}

export async function showSky(scene: THREE.Scene, sky: Sky | null, sun: Sun, load: LoadFile): Promise<void> {
  if (!sky) {
    scene.background = new THREE.Color(PLAIN_SKY).multiplyScalar(BRIGHTNESS);
    return;
  }
  const picture = await loadSky(sky, load);
  const { x, y, z } = positionWorldDirection.normalize();
  const compass = atan(z, x).div(Math.PI * 2).add(0.25);
  const across = compass.add((sky.sunAt - sun.compass) / 360);
  const up = float(y).clamp(-1, 1).asin().div(Math.PI).add(0.5);
  scene.backgroundNode = texture(picture, vec2(across, up)).level(int(0)).rgb.mul(BRIGHTNESS);
}
