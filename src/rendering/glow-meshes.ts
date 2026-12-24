import * as THREE from 'three/webgpu';
import type { PlacedItem } from '../home-builder/items.ts';
import { placeLamps } from '../home-builder/lamps.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import { OWN_MATERIALS, type Home, type Lamp } from '../scene-contract/home.ts';
import type { Colour } from './eye.ts';
import { findGlows, type Glow } from './glow.ts';
import type { LightShape } from './light-patches.ts';

const STEP = 0.03;
const OWN_FITTING = 0.15;

const roundLight = (part: number): number => (part > 0 ? Math.exp(Math.round(Math.log(part) / STEP) * STEP) : 0);

export function knowColours({ materials }: Pick<Home, 'materials'>): (material: string) => Colour {
  const colours = new Map([...OWN_MATERIALS, ...materials].map(({ id, colour }) => [id, new THREE.Color(colour).toArray() as unknown as Colour]));
  return (material) => colours.get(material)!;
}

export function listGlows(lamps: readonly Lamp[], home: Pick<Home, 'materials'>, placed: readonly PlacedItem[], made: ReadonlyMap<string, readonly MadePart[]>): readonly Glow[] {
  const colourOf = knowColours(home);
  return placeLamps(lamps, placed, made).flatMap((lamp) => findGlows(lamp, colourOf));
}

export function darkenNear(shapes: readonly LightShape[], glows: readonly Glow[]): readonly LightShape[] {
  const isNear = (positions: Float32Array, first: number): boolean => glows.some(({ at }) => Math.hypot(...at.map((part, axis) => (positions[first + axis]! + positions[first + 3 + axis]! + positions[first + 6 + axis]!) / 3 - part)) < OWN_FITTING);
  return shapes.map((shape) => ({ ...shape, colours: shape.colours.map((part, index) => (isNear(shape.positions, Math.floor(index / 3) * 9) ? 0 : part)) }));
}

function buildMesh(corners: Float32Array, side: THREE.Side, light: Colour): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(corners, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: 0x000000, emissive: new THREE.Color(...light), side }));
}

export function buildGlows(glows: readonly Glow[]): readonly THREE.Mesh[] {
  return glows.flatMap(({ triangles, light, dark }) => {
    const alike = Map.groupBy(Array.from({ length: light.length / 3 }, (_, index) => index), (index) => [...light.subarray(index * 3, index * 3 + 3)].map(roundLight).join());
    const shining = [...alike].map(([key, group]) => buildMesh(Float32Array.from(group.flatMap((index) => [...triangles.subarray(index * 9, index * 9 + 9)])), THREE.FrontSide, key.split(',').map(Number) as unknown as Colour));
    return [...shining, ...(dark.length > 0 ? [buildMesh(dark, THREE.DoubleSide, [0, 0, 0])] : [])];
  });
}
