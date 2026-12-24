import * as THREE from 'three/webgpu';
import { Fn, float, floor, fract, texture, vec2 } from 'three/tsl';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Room, Sun } from '../scene-contract/home.ts';
import { towardsSun } from '../scene-contract/sun.ts';

export const SHADOW_LAYER = 1;

const STRENGTH = 20;
const HAZE = [0.06, 0.099, 0.197] as const;
const SHADOW_TEXEL = 0.007;
const LARGEST_SHADOW = 4096;
const SMALLEST_SHADOW = 256;
export const JOINT = 0.03;
const MARGIN = 0.1;
const FAR_AWAY = 60;
const BLUR_TEXELS = 2.5;

export interface SunLight {
  readonly towards: Vec3;
  readonly blur: number;
  readonly parts: readonly THREE.Object3D[];
  refreshShadows(): void;
}

export function sunColour(height: number): readonly [number, number, number] {
  const air = 1 / (Math.sin((height * Math.PI) / 180) + 0.50572 * (height + 6.07995) ** -1.6364);
  return HAZE.map((haze) => Math.exp(-haze * air)) as [number, number, number];
}

const softShadow = Fn(({ depthTexture, shadowCoord, shadow }: { depthTexture: THREE.Texture; shadowCoord: THREE.Node<'vec3'>; shadow: THREE.LightShadow }) => {
  const size = vec2(shadow.mapSize.x, shadow.mapSize.y);
  const place = shadowCoord.xy.mul(size).add(0.5);
  const part = fract(place);
  const base = floor(place).sub(0.5);
  const weights = (step: THREE.Node<'float'>) => [float(4).sub(step.mul(3)), float(7), step.mul(3).add(1)] as const;
  const offsets = (step: THREE.Node<'float'>) => {
    const [first, second, third] = weights(step);
    return [float(3).sub(step.mul(2)).div(first).sub(2), step.add(3).div(second), step.div(third).add(2)] as const;
  };
  const [acrossWeights, upWeights] = [weights(part.x), weights(part.y)];
  const [across, up] = [offsets(part.x), offsets(part.y)];
  const samples = upWeights.flatMap((upWeight, row) =>
    acrossWeights.map((acrossWeight, column) => texture(depthTexture, base.add(vec2(across[column]!, up[row]!)).div(size)).compare(shadowCoord.z).mul(acrossWeight).mul(upWeight)),
  );
  return samples.reduce((sum, sample) => sum.add(sample) as typeof sample).div(144);
});

function fitShadow(shadow: THREE.DirectionalLightShadow, light: THREE.DirectionalLight, rooms: readonly Room[]): void {
  const { camera } = shadow;
  camera.position.copy(light.position);
  camera.lookAt(light.target.position);
  camera.updateMatrixWorld();
  const corners = rooms.flatMap(({ outline, height }) => outline.flatMap(([x, z]) => [0, height].map((y) => new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))));
  const seen = new THREE.Box3().setFromPoints(corners).expandByScalar(MARGIN);
  [camera.left, camera.right, camera.bottom, camera.top] = [seen.min.x, seen.max.x, seen.min.y, seen.max.y];
  [camera.near, camera.far] = [0.1, -seen.min.z];
  camera.updateProjectionMatrix();
  shadow.bias = JOINT / (camera.far - camera.near);
  const texels = (metres: number): number => Math.min(Math.max(Math.ceil(metres / SHADOW_TEXEL), SMALLEST_SHADOW), LARGEST_SHADOW);
  shadow.mapSize.set(texels(seen.max.x - seen.min.x), texels(seen.max.y - seen.min.y));
}

export function createSunlight(sun: Sun, rooms: readonly Room[]): THREE.DirectionalLight {
  const corners = rooms.flatMap(({ outline }) => outline);
  const middle = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length) as [number, number];
  const light = new THREE.DirectionalLight(new THREE.Color(...sunColour(sun.height)), STRENGTH);
  light.target.position.set(middle[0], 1, middle[1]);
  light.position.copy(light.target.position).addScaledVector(new THREE.Vector3(...towardsSun(sun)), FAR_AWAY);
  light.target.updateMatrixWorld();
  return light;
}

const NO_SUN: SunLight = { towards: [0, 1, 0], blur: 0, parts: [], refreshShadows: () => {} };

export function createSun(sun: Sun | null, rooms: readonly Room[], shape: readonly Vec3[]): SunLight {
  if (!sun) return NO_SUN;
  const light = createSunlight(sun, rooms);
  light.castShadow = true;
  const { shadow } = light;
  fitShadow(shadow, light, rooms);
  shadow.camera.layers.set(SHADOW_LAYER);
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  shadow.filterNode = softShadow;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.flat(), 3));
  const blocker = new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial());
  blocker.name = 'shadow-shape';
  blocker.castShadow = true;
  blocker.layers.set(SHADOW_LAYER);
  return {
    towards: towardsSun(sun),
    blur: ((shadow.camera.right - shadow.camera.left) / shadow.mapSize.x) * BLUR_TEXELS,
    parts: [light, light.target, blocker],
    refreshShadows: () => {
      shadow.needsUpdate = true;
    },
  };
}
