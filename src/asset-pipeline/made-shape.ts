import type { Joint } from '../home-builder/joints.ts';
import type { Shape } from '../home-builder/model-shape.ts';
import type { Flat, Vec3 } from '../home-builder/surface.ts';

export interface MadePart {
  readonly material: string;
  readonly look?: 'sheer' | 'hidden' | 'print' | 'glass';
  readonly glow?: 'bulb' | 'shade';
  readonly feel?: 'cloth';
  readonly joint?: Joint;
  readonly isInside?: true;
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly places: readonly number[];
  readonly colours?: readonly number[];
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

export function buildBox(material: string, low: Vec3, high: Vec3): MadePart {
  const faces = [0, 1, 2].flatMap((axis) => {
    const [across, up] = [(axis + 1) % 3, (axis + 2) % 3] as [number, number];
    return [low, high].map((side, isFar) => ({
      corners: [[low, low], [high, low], [high, high], [low, high]].map(([a, b]) => {
        const corner = [0, 0, 0];
        [corner[axis], corner[across], corner[up]] = [side[axis]!, a![across]!, b![up]!];
        return corner;
      }),
      normal: [0, 1, 2].map((other) => (other === axis ? isFar * 2 - 1 : 0)),
      places: [[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([a, b]) => [a! * (high[across]! - low[across]!), b! * (high[up]! - low[up]!)]),
      order: isFar === 1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2],
    }));
  });
  return {
    material,
    positions: faces.flatMap(({ corners }) => corners.flat()),
    normals: faces.flatMap(({ normal }) => [normal, normal, normal, normal].flat()),
    places: faces.flatMap(({ places }) => places),
    indices: faces.flatMap(({ order }, face) => order.map((corner) => face * 4 + corner)),
  };
}

export function splitGlass(pane: MadePart, through: number): readonly [face: MadePart, rim: MadePart] {
  const isFace = (index: number): boolean => {
    const first = index - (index % 3);
    return pane.indices.slice(first, first + 3).every((corner) => Math.abs(pane.normals[corner * 3 + through]!) > 0.9);
  };
  return [
    { ...pane, look: 'glass', indices: pane.indices.filter((_, index) => isFace(index)) },
    { ...pane, indices: pane.indices.filter((_, index) => !isFace(index)) },
  ];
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

export function joinParts(parts: readonly MadePart[]): readonly MadePart[] {
  const groups = Map.groupBy(parts, ({ material, look, joint, isInside }) => `${material} ${look} ${joint?.id} ${isInside}`);
  return [...groups.values()].map((group) => {
    let corners = 0;
    const indices = group.flatMap((part) => {
      const first = corners;
      corners += part.positions.length / 3;
      return part.indices.map((corner) => corner + first);
    });
    return { ...group[0]!, positions: group.flatMap(({ positions }) => positions), normals: group.flatMap(({ normals }) => normals), places: group.flatMap(({ places }) => places), ...(group[0]!.colours ? { colours: group.flatMap(({ colours }) => colours!) } : {}), indices };
  });
}
