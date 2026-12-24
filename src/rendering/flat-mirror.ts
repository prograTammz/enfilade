import type { Vec3 } from '../home-builder/surface.ts';

export type Corners = readonly [Vec3, Vec3, Vec3, Vec3];

export interface Triangle {
  readonly corners: readonly [Vec3, Vec3, Vec3];
  readonly roughness: number;
  readonly metalness: number;
}

interface Flat {
  readonly corners: Triangle['corners'];
  readonly normal: Vec3;
  readonly depth: number;
  readonly area: number;
}

const [ROUGHEST, LEAST_METAL, SMALLEST] = [0.1, 0.8, 0.05];
const [SAME_WAY, SAME_DEPTH] = [0.9995, 0.001];
const UPRIGHT = 0.9;

export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

function flatten({ corners }: Triangle): Flat {
  const [a, b, c] = corners;
  const across = cross(minus(b, a), minus(c, a));
  const normal = unit(across);
  return { corners, normal, depth: dot(normal, a), area: Math.hypot(...across) / 2 };
}

const areaOf = (flats: readonly Flat[]): number => flats.reduce((sum, { area }) => sum + area, 0);
const larger = (a: readonly Flat[], b: readonly Flat[]): readonly Flat[] => (areaOf(b) > areaOf(a) ? b : a);

export function findFlatMirror(triangles: readonly Triangle[]): Corners | null {
  const smooth = triangles.filter(({ roughness, metalness }) => roughness <= ROUGHEST && metalness >= LEAST_METAL).map(flatten);
  const rough = Map.groupBy(smooth, ({ normal, depth }) => [...normal.map((part) => Math.round(part * 20)), Math.round(depth * 100)].join());
  const [first] = [...rough.values()].reduce<readonly Flat[]>(larger, []).toSorted((a, b) => b.area - a.area);
  if (!first) return null;
  const { normal, depth } = first;
  const glass = smooth.filter((flat) => dot(flat.normal, normal) > SAME_WAY && Math.abs(flat.depth - depth) < SAME_DEPTH);
  if (areaOf(glass) < SMALLEST) return null;
  const across = unit(cross(Math.abs(normal[1]) < UPRIGHT ? [0, 1, 0] : [0, 0, -1], normal));
  const up = cross(normal, across);
  const [left, right, low, high] = [across, up].flatMap((way) => {
    const reach = glass.flatMap(({ corners }) => corners.map((corner) => dot(corner, way)));
    return [reach.reduce((a, b) => Math.min(a, b)), reach.reduce((a, b) => Math.max(a, b))];
  }) as [number, number, number, number];
  const place = (x: number, y: number): Vec3 => [0, 1, 2].map((axis) => across[axis]! * x + up[axis]! * y + normal[axis]! * depth) as unknown as Vec3;
  return [place(left, low), place(right, low), place(right, high), place(left, high)];
}
