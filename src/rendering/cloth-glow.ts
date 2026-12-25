import * as THREE from 'three/webgpu';
import { cornersOf, type PlacedJoint } from '../home-builder/joints.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Tracer } from './bake.ts';
import type { Colour } from './eye.ts';
import type { Glow } from './glow.ts';

const PATCH = 0.2;

interface Patch {
  readonly middle: Vec3;
  readonly corners: readonly [Vec3, Vec3, Vec3, Vec3];
}

const between = (a: Vec3, b: Vec3, share: number): Vec3 => a.map((part, axis) => part + (b[axis]! - part) * share) as unknown as Vec3;

function cutIntoPatches(place: PlacedJoint): { readonly patches: readonly Patch[]; readonly inward: Vec3 } {
  const corners = cornersOf(place, 1);
  const [low, right, up] = [0, 1, 2].map((corner) => between(corners[corner]!, corners[corner + 4]!, 0.5)) as [Vec3, Vec3, Vec3];
  const [wide, tall] = [right, up].map((end) => new THREE.Vector3(...end).sub(new THREE.Vector3(...low))) as [THREE.Vector3, THREE.Vector3];
  const [columns, rows] = [wide, tall].map((edge) => Math.max(Math.round(edge.length() / PATCH), 1)) as [number, number];
  const at = (column: number, row: number): Vec3 => new THREE.Vector3(...low).addScaledVector(wide, column / columns).addScaledVector(tall, row / rows).toArray();
  const patches = Array.from({ length: columns * rows }, (_, index): Patch => {
    const [column, row] = [index % columns, Math.floor(index / columns)];
    return { middle: at(column + 0.5, row + 0.5), corners: [at(column, row), at(column + 1, row), at(column + 1, row + 1), at(column, row + 1)] };
  });
  return { patches, inward: new THREE.Vector3().crossVectors(wide, tall).normalize().toArray() };
}

export async function findClothGlow(tracer: Pick<Tracer, 'lightPoints'>, place: PlacedJoint, colour: Colour, rays: number): Promise<Glow> {
  const { patches, inward } = cutIntoPatches(place);
  const outward = inward.map((part) => -part);
  const lights = await tracer.lightPoints(Float32Array.from(patches.flatMap(({ middle }) => middle)), Float32Array.from(patches.flatMap(() => outward)), rays, true);
  return {
    at: patches[Math.floor(patches.length / 2)]!.middle,
    triangles: Float32Array.from(patches.flatMap(({ corners: [a, b, c, d] }) => [a, b, c, a, c, d].flat())),
    light: Float32Array.from({ length: patches.length * 6 }, (_, index) => (lights[Math.floor(index / 6) * 3 + (index % 3)]! * colour[index % 3]!) / Math.PI),
    dark: new Float32Array(0),
  };
}
