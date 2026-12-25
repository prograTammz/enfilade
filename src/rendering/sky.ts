import * as THREE from 'three/webgpu';
import { atan, float, int, positionWorldDirection, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { Sky } from '../scene-contract/home.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
import { loadPicture, type LoadFile } from './pictures.ts';
import type { Hour } from './times.ts';

const PLAIN_DAY = new THREE.Color(0xbfd9ee);
const PLAIN_NIGHT = new THREE.Color(0.000012, 0.000011, 0.000012);
const PLAIN_WIDTH = 64;
const BRIGHTNESS = 1.6;

async function loadSky(sky: Sky, load: LoadFile): Promise<THREE.Texture> {
  const picture = await loadPicture(load, sky.picture, 'colour');
  picture.generateMipmaps = false;
  picture.minFilter = THREE.LinearFilter;
  picture.anisotropy = 1;
  return picture;
}

const plainSky = ({ sun }: Daytime): THREE.Color => (sun ? PLAIN_DAY : PLAIN_NIGHT);
const findTurn = ({ sun }: Daytime, { sunAt }: Sky): number => (sunAt - (sun?.compass ?? 0)) / 360;

function createPlainSky(time: Daytime): THREE.Texture {
  const colour = plainSky(time).toArray().map(THREE.DataUtils.toHalfFloat);
  const texels = Uint16Array.from({ length: PLAIN_WIDTH * (PLAIN_WIDTH / 2) * 4 }, (_, index) => (index % 4 === 3 ? 1 : colour[index % 4]!));
  const picture = new THREE.DataTexture(texels, PLAIN_WIDTH, PLAIN_WIDTH / 2, THREE.RGBAFormat, THREE.HalfFloatType);
  picture.needsUpdate = true;
  return picture;
}

export async function lightWithSky(scene: THREE.Scene, time: Daytime, load: LoadFile): Promise<void> {
  const { sky } = time;
  const picture = sky ? await loadSky(sky, load) : createPlainSky(time);
  picture.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = picture;
  scene.backgroundIntensity = BRIGHTNESS;
  scene.backgroundRotation.y = sky ? (findTurn(time, sky) - 0.25) * Math.PI * 2 : 0;
}

async function seeSky(time: Daytime, load: LoadFile): Promise<THREE.Node<'vec3'>> {
  const { sky } = time;
  if (!sky) return vec3(...plainSky(time).toArray());
  const picture = await loadSky(sky, load);
  const { x, y, z } = positionWorldDirection.normalize();
  const compass = atan(z, x).div(Math.PI * 2).add(0.25);
  const across = compass.add(findTurn(time, sky));
  const up = float(y).clamp(-1, 1).asin().div(Math.PI).add(0.5);
  return texture(picture, vec2(across, up)).level(int(0)).rgb;
}

export async function showSky(scene: THREE.Scene, hours: readonly Hour[], load: LoadFile): Promise<void> {
  const [only, ...others] = hours;
  if (only && others.length === 0 && !only.time.sky) {
    scene.background = plainSky(only.time).clone().multiplyScalar(BRIGHTNESS);
    return;
  }
  const skies = await Promise.all(hours.map(async (hour) => (await seeSky(hour.time, load)).mul(uniform(hour.share).onRenderUpdate(() => hour.share))));
  scene.backgroundNode = skies.reduce((sum, sky) => sum.add(sky)).mul(BRIGHTNESS);
}
