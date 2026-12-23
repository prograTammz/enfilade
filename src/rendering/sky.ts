import * as THREE from 'three/webgpu';
import { atan, float, int, positionWorldDirection, texture, vec2 } from 'three/tsl';
import type { Sky, Sun } from '../scene-contract/home.ts';
import { loadPicture, type LoadFile } from './pictures.ts';

const PLAIN_SKY = 0xbfd9ee;
const BRIGHTNESS = 1.6;

export async function showSky(scene: THREE.Scene, sky: Sky | null, sun: Sun, load: LoadFile): Promise<void> {
  if (!sky) {
    scene.background = new THREE.Color(PLAIN_SKY).multiplyScalar(BRIGHTNESS);
    return;
  }
  const picture = await loadPicture(load, sky.picture, 'colour');
  picture.generateMipmaps = false;
  picture.minFilter = THREE.LinearFilter;
  picture.anisotropy = 1;
  const { x, y, z } = positionWorldDirection.normalize();
  const compass = atan(z, x).div(Math.PI * 2).add(0.25);
  const across = compass.add((sky.sunAt - sun.compass) / 360);
  const up = float(y).clamp(-1, 1).asin().div(Math.PI).add(0.5);
  scene.backgroundNode = texture(picture, vec2(across, up)).level(int(0)).rgb.mul(BRIGHTNESS);
}
