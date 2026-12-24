import * as THREE from 'three/webgpu';
import { attribute, materialColor, normalWorldGeometry, positionWorld, vec3 } from 'three/tsl';
import type { PlacedLamp } from '../home-builder/lamps.ts';
import { findGlows, clothLight } from './glow.ts';
import { ROOM_NUMBER } from './probe-light.ts';
import type { Reflections } from './reflections.ts';
import type { RoomLight } from './room-light.ts';
import type { LitGroup } from './switches.ts';

export interface Shining {
  readonly lamp: PlacedLamp;
  readonly strength: LitGroup['strength'];
}

const TUBE = 0x141414;
const LIGHT = 'light';
const STRAIGHT = clothLight([0, 0, 0], [0, 0, 1], [0, 0, 1]);
const WHITE = [1, 1, 1] as const;

export function shineAsBulb(material: THREE.MeshStandardNodeMaterial, { lamp, strength }: Shining): void {
  const [bulb] = findGlows(lamp, () => WHITE);
  material.emissiveNode = strength.mul(bulb!.light[0]!);
}

export function shineAsCloth(material: THREE.MeshStandardNodeMaterial, { lamp, strength }: Shining): void {
  const way = positionWorld.sub(vec3(...lamp.at));
  const far = way.length();
  const cloth = way.dot(normalWorldGeometry).div(far).abs().mul(STRAIGHT).div(far.mul(far));
  material.emissiveNode = vec3((material.colorNode ?? materialColor) as THREE.Node<'vec3'>).mul(strength).mul(cloth);
}

function buildCorners(corners: Float32Array, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function buildFitting(corners: Float32Array, room: string, light: Pick<RoomLight, 'onFurniture' | 'numberOf'>, reflections: Pick<Reflections, 'in'>): THREE.Mesh {
  const material = new THREE.MeshStandardNodeMaterial({ color: TUBE, side: THREE.DoubleSide });
  const fitting = buildCorners(corners, Object.assign(material, { lightMapNode: light.onFurniture(room), envNode: reflections.in(room) }));
  fitting.geometry.setAttribute(ROOM_NUMBER, new THREE.InstancedBufferAttribute(Float32Array.of(light.numberOf(room)), 1));
  fitting.receiveShadow = true;
  return fitting;
}

export function buildFreeLamps(shining: readonly Shining[], light: Pick<RoomLight, 'onFurniture' | 'numberOf'>, reflections: Pick<Reflections, 'in'>): readonly THREE.Mesh[] {
  return shining.filter(({ lamp }) => lamp.shades.length === 0).flatMap(({ lamp, strength }) =>
    findGlows(lamp, () => WHITE).flatMap(({ triangles, light: shine, dark }) => {
      const material = new THREE.MeshBasicNodeMaterial();
      material.colorNode = attribute<'vec3'>(LIGHT, 'vec3').mul(strength);
      const glowing = buildCorners(triangles, material);
      glowing.geometry.setAttribute(LIGHT, new THREE.BufferAttribute(Float32Array.from({ length: triangles.length }, (_, index) => shine[Math.floor(index / 9) * 3 + (index % 3)]!), 3));
      return [glowing, ...(dark.length > 0 ? [buildFitting(dark, lamp.room, light, reflections)] : [])];
    }));
}
