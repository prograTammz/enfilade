import type { Flat, Vec3 } from '../home-builder/surface.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { smoothNormals, type MadePart } from './made-shape.ts';

export type Corner = readonly [across: number, along: number];

export interface Outline {
  readonly width: number;
  readonly depth: number;
  readonly front: Corner;
  readonly back: Corner;
  readonly at?: Flat;
}

export type Ring = readonly Vec3[];

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const STEPS = 12;
const SHARPEST = 0.0005;
const SAME = 1e-7;

export function roundOutline({ width, depth, front, back, at = [0, 0] }: Outline, steps = STEPS): readonly Flat[] {
  const quarter = Array.from({ length: steps + 1 }, (_, step) => wayOf((step * 90) / steps));
  return ([[1, 1, front], [-1, 1, front], [-1, -1, back], [1, -1, back]] as const).flatMap(([sideX, sideZ, corner], index) => {
    const [across, along] = [Math.min(Math.max(corner[0], SHARPEST), width / 2), Math.min(Math.max(corner[1], SHARPEST), depth / 2)];
    const turned = index % 2 === 0 ? quarter : quarter.toReversed();
    return turned.map(([cos, sin]): Flat => [at[0] + sideX * (width / 2 - across + across * cos), at[1] + sideZ * (depth / 2 - along + along * sin)]);
  });
}

export const shrink = ({ width, depth, front, back, at }: Outline, by: number): Outline => ({
  width: width - 2 * by,
  depth: depth - 2 * by,
  front: [front[0] - by, front[1] - by],
  back: [back[0] - by, back[1] - by],
  ...(at ? { at } : {}),
});

export const ringAt = (outline: Outline, height: number, steps = STEPS): Ring => roundOutline(outline, steps).map(([x, z]) => [x, height, z]);

export const pointAt = ([x, z]: Flat, height: number, steps = STEPS): Ring => Array.from({ length: (steps + 1) * 4 }, () => [x, height, z]);

const distance = (a: Vec3, b: Vec3): number => {
  const [x, y, z] = minus(a, b);
  return Math.sqrt(x * x + y * y + z * z);
};

const isSame = (a: Vec3, b: Vec3): boolean => distance(a, b) < SAME;

export function buildLoft(material: string, rings: readonly Ring[]): MadePart {
  const around = rings[0]!.length;
  const lengthOf = (ring: Ring): number => ring.reduce((sum, point, index) => sum + distance(point, ring[(index + 1) % around]!), 0);
  const longest = rings.reduce((most, ring) => (lengthOf(ring) > lengthOf(most) ? ring : most));
  const along = [0];
  for (let column = 1; column <= around; column += 1) along.push(along[column - 1]! + distance(longest[column - 1]!, longest[column % around]!));
  const up = [0];
  for (let row = 1; row < rings.length; row += 1) up.push(up[row - 1]! + distance(rings[row - 1]![0]!, rings[row]![0]!));
  const corners = rings.flatMap((ring, row) => Array.from({ length: around + 1 }, (_, column) => ({ point: ring[column % around]!, column, row })));
  const welded = corners.map(({ point, row }) => row * around + rings[row]!.findIndex((other) => isSame(other, point)));
  const indices = corners.flatMap(({ column, row }, here) => {
    if (column === around || row === rings.length - 1) return [];
    const above = here + around + 1;
    return [[here, above, here + 1], [here + 1, above, above + 1]].filter((triangle) => triangle.every((corner, index) => !isSame(corners[corner]!.point, corners[triangle[(index + 1) % 3]!]!.point))).flat();
  });
  const normals = smoothNormals(rings.flat(2), indices.map((corner) => welded[corner]!));
  return {
    material,
    positions: corners.flatMap(({ point }) => point),
    normals: welded.flatMap((corner) => normals.slice(corner * 3, corner * 3 + 3)),
    places: corners.flatMap(({ column, row }) => [along[column]!, up[row]!]),
    indices,
  };
}

export function smoothLine(points: readonly Flat[], steps: number): readonly Flat[] {
  const slopeAt = (index: number): number => {
    const [before, after] = [points[Math.max(index - 1, 0)]!, points[Math.min(index + 1, points.length - 1)]!];
    return (after[1] - before[1]) / (after[0] - before[0]);
  };
  const between = points.slice(1).flatMap((to, index) => {
    const from = points[index]!;
    const wide = to[0] - from[0];
    return Array.from({ length: steps }, (_, step): Flat => {
      const share = step / steps;
      const left = 1 - share;
      const [start, end] = [from[1] + slopeAt(index) * wide * share, to[1] - slopeAt(index + 1) * wide * left];
      const blend = share * share * (3 - 2 * share);
      return [from[0] + wide * share, start * (1 - blend) + end * blend];
    });
  });
  return [...between, points.at(-1)!];
}

export const roundEdge = (radius: number, steps = 5): readonly (readonly [inset: number, drop: number])[] =>
  Array.from({ length: steps + 1 }, (_, step) => {
    const [cos, sin] = wayOf((step * 90) / steps);
    return [radius * (1 - cos), radius * (1 - sin)];
  });

export function buildSlab(material: string, outline: Outline, low: number, high: number, edge: number, steps = STEPS): MadePart {
  const middle = outline.at ?? [0, 0];
  const rounded = roundEdge(edge);
  const below = rounded.toReversed().map(([inset, drop]) => ringAt(shrink(outline, inset), low + drop, steps));
  const above = rounded.map(([inset, drop]) => ringAt(shrink(outline, inset), high - drop, steps));
  return buildLoft(material, [pointAt(middle, low, steps), below[0]!, ...below, ...above, above.at(-1)!, pointAt(middle, high, steps)]);
}

export function buildFrame(material: string, outline: Outline, low: number, high: number, wide: number, edge: number, steps = STEPS): MadePart {
  const down = roundEdge(edge, 3);
  const up = down.toReversed();
  const rings = [
    ...up.map(([inset, drop]) => ringAt(shrink(outline, inset), low + drop, steps)),
    ...down.map(([inset, drop]) => ringAt(shrink(outline, inset), high - drop, steps)),
    ...up.map(([inset, drop]) => ringAt(shrink(outline, wide - inset), high - drop, steps)),
    ...down.map(([inset, drop]) => ringAt(shrink(outline, wide - inset), low + drop, steps)),
  ];
  return buildLoft(material, [...rings, rings[0]!]);
}

export function standUp(part: MadePart, height: number): MadePart {
  const turn = (list: readonly number[], lift: number): readonly number[] => list.map((_, index) => (index % 3 === 0 ? list[index]! : index % 3 === 1 ? lift - list[index + 1]! : list[index - 1]!));
  return { ...part, positions: turn(part.positions, height), normals: turn(part.normals, 0) };
}

export function buildRoundBox(material: string, low: Vec3, high: Vec3, edge: number): MadePart {
  const corner: Corner = [edge, edge];
  return buildSlab(material, { width: high[0] - low[0], depth: high[2] - low[2], front: corner, back: corner, at: [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2] }, low[1], high[1], edge, 4);
}

const unit = (way: Vec3): Vec3 => {
  const length = distance(way, [0, 0, 0]) || 1;
  return [way[0] / length, way[1] / length, way[2] / length];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function buildTube(material: string, path: readonly Vec3[], radius: number, sideways: Vec3, sides = 20): MadePart {
  const rings = path.map((point, index): Ring => {
    const way = unit(minus(path[Math.min(index + 1, path.length - 1)]!, path[Math.max(index - 1, 0)]!));
    const other = cross(sideways, way);
    return Array.from({ length: sides }, (_, side) => {
      const [cos, sin] = wayOf((side * 360) / sides);
      return [0, 1, 2].map((axis) => point[axis]! + radius * (cos * sideways[axis]! + sin * other[axis]!)) as [number, number, number];
    });
  });
  const cap = (point: Vec3): Ring => Array.from({ length: sides }, () => point);
  return buildLoft(material, [cap(path[0]!), rings[0]!, ...rings, rings.at(-1)!, cap(path.at(-1)!)]);
}

export function bend(from: Vec3, corner: Vec3, to: Vec3, radius: number, steps = 8): readonly Vec3[] {
  const [back, on] = [unit(minus(from, corner)), unit(minus(to, corner))];
  return Array.from({ length: steps + 1 }, (_, step) => {
    const [cos, sin] = wayOf((step * 90) / steps);
    return [0, 1, 2].map((axis) => corner[axis]! + radius * (back[axis]! * (1 - sin) + on[axis]! * (1 - cos))) as [number, number, number];
  });
}
