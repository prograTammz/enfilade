import * as THREE from 'three/webgpu';
import { Fn, float, floor, fract, reference, texture, uniform, vec2 } from 'three/tsl';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Room, Sun } from '../scene-contract/home.ts';
import { towardsSun } from '../scene-contract/sun.ts';
import type { Hour } from './times.ts';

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
  readonly towards: THREE.UniformNode<'vec3', THREE.Vector3>;
  readonly blur: THREE.UniformNode<'float', number>;
  readonly parts: readonly THREE.Object3D[];
  refreshShadows(): void;
  followTime(): void;
}

export function sunColour(height: number): readonly [number, number, number] {
  const air = 1 / (Math.sin((height * Math.PI) / 180) + 0.50572 * (height + 6.07995) ** -1.6364);
  return HAZE.map((haze) => Math.exp(-haze * air)) as [number, number, number];
}

const softShadow = Fn(({ depthTexture, shadowCoord, shadow }: { depthTexture: THREE.Texture; shadowCoord: THREE.Node<'vec3'>; shadow: THREE.LightShadow }) => {
  const size = vec2(reference('mapSize', 'vec2', shadow) as unknown as THREE.Node<'vec2'>);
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

function aimSunlight(light: THREE.DirectionalLight, sun: Sun): void {
  light.color.setRGB(...sunColour(sun.height));
  light.position.copy(light.target.position).addScaledVector(new THREE.Vector3(...towardsSun(sun)), FAR_AWAY);
}

export function createSunlight(sun: Sun, rooms: readonly Room[]): THREE.DirectionalLight {
  const corners = rooms.flatMap(({ outline }) => outline);
  const middle = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length) as [number, number];
  const light = new THREE.DirectionalLight(undefined, STRENGTH);
  light.target.position.set(middle[0], 1, middle[1]);
  light.target.updateMatrixWorld();
  aimSunlight(light, sun);
  return light;
}

export function chooseSun(hours: readonly Hour[]): { readonly sun: Sun; readonly share: number } | null {
  const [first, second] = hours.flatMap(({ time: { sun }, share }) => (sun ? [{ sun, share }] : [])).toSorted((a, b) => b.share - a.share);
  return first ? { sun: first.sun, share: first.share - (second?.share ?? 0) } : null;
}

export function createSun(hours: readonly Hour[], rooms: readonly Room[], shape: readonly Vec3[]): SunLight {
  const [towards, blur] = [uniform(new THREE.Vector3(0, 1, 0)), uniform(0)];
  const start = chooseSun(hours);
  if (!start) return { towards, blur, parts: [], refreshShadows: () => {}, followTime: () => {} };
  const light = createSunlight(start.sun, rooms);
  light.castShadow = true;
  const { shadow } = light;
  shadow.camera.layers.set(SHADOW_LAYER);
  shadow.autoUpdate = false;
  shadow.filterNode = softShadow;

  let shown: Sun | null = null;
  const show = (sun: Sun): void => {
    if (sun === shown) return;
    shown = sun;
    aimSunlight(light, sun);
    fitShadow(shadow, light, rooms);
    shadow.needsUpdate = true;
    towards.value.set(...towardsSun(sun));
    blur.value = ((shadow.camera.right - shadow.camera.left) / shadow.mapSize.x) * BLUR_TEXELS;
  };
  show(start.sun);
  light.intensity = STRENGTH * start.share;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.flat(), 3));
  const blocker = new THREE.Mesh(geometry, new THREE.MeshBasicNodeMaterial());
  blocker.name = 'shadow-shape';
  blocker.castShadow = true;
  blocker.layers.set(SHADOW_LAYER);
  let isOld = false;
  return {
    towards,
    blur,
    parts: [light, light.target, blocker],
    refreshShadows() {
      if (light.intensity > 0) shadow.needsUpdate = true;
      else isOld = true;
    },
    followTime() {
      const { sun, share } = chooseSun(hours)!;
      light.intensity = STRENGTH * share;
      if (share <= 0) return;
      show(sun);
      if (isOld) shadow.needsUpdate = true;
      isOld = false;
    },
  };
}
