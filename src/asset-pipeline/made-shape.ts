import type { Shape } from '../home-builder/model-shape.ts';
import type { Flat, Vec3 } from '../home-builder/surface.ts';

export interface MadePart {
  readonly material: string;
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly places: readonly number[];
  readonly indices: readonly number[];
}

export function smoothNormals(positions: readonly number[], indices: readonly number[]): readonly number[] {
  const normals = positions.map(() => 0);
  for (let first = 0; first < indices.length; first += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => indices[first + corner]! * 3) as [number, number, number];
    const [abX, abY, abZ] = [0, 1, 2].map((axis) => positions[b + axis]! - positions[a + axis]!) as [number, number, number];
    const [acX, acY, acZ] = [0, 1, 2].map((axis) => positions[c + axis]! - positions[a + axis]!) as [number, number, number];
    const face = [abY * acZ - abZ * acY, abZ * acX - abX * acZ, abX * acY - abY * acX];
    for (const corner of [a, b, c]) for (let axis = 0; axis < 3; axis += 1) normals[corner + axis]! += face[axis]!;
  }
  for (let first = 0; first < normals.length; first += 3) {
    const [x, y, z] = [normals[first]!, normals[first + 1]!, normals[first + 2]!];
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let axis = 0; axis < 3; axis += 1) normals[first + axis]! /= length;
  }
  return normals;
}

export function buildSheet(material: string, columns: number, rows: number, pointAt: (column: number, row: number) => Vec3, placeAt: (column: number, row: number) => Flat): MadePart {
  const cells = Array.from({ length: columns * rows }, (_, index) => [index % columns, Math.floor(index / columns)] as const);
  const positions = cells.flatMap(([column, row]) => pointAt(column, row));
  const indices = cells.flatMap(([column, row], corner) => (column === columns - 1 || row === rows - 1 ? [] : [corner, corner + columns, corner + 1, corner + 1, corner + columns, corner + columns + 1]));
  return { material, positions, normals: smoothNormals(positions, indices), places: cells.flatMap(([column, row]) => placeAt(column, row)), indices };
}

export function toShape(parts: readonly MadePart[]): Shape {
  let corners = 0;
  const indices = parts.flatMap((part) => {
    const first = corners;
    corners += part.positions.length / 3;
    return part.indices.map((corner) => corner + first);
  });
  return { positions: new Float32Array(parts.flatMap(({ positions }) => positions)), indices: new Uint32Array(indices) };
}
