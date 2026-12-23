import type { Vec3 } from '../home-builder/surface.ts';
import type { MadePart } from './made-shape.ts';

type Mesh = Pick<MadePart, 'positions' | 'normals' | 'indices'>;

const PIXEL_FROM_HALF_A_METRE = 0.00065;
const LOOSEST = 0.0045;
const FARTHEST_START = 0.003;

const cornerOf = (list: readonly number[], corner: number): Vec3 => [list[corner * 3]!, list[corner * 3 + 1]!, list[corner * 3 + 2]!];
const nameOf = (point: Vec3): string => point.map((metres) => Math.round(metres * 1e7)).join();

export function trianglesOf({ indices }: Mesh): readonly Vec3[] {
  return Array.from({ length: indices.length / 3 }, (_, index) => [indices[index * 3]!, indices[index * 3 + 1]!, indices[index * 3 + 2]!]);
}

export function volumeOf(mesh: Mesh): number {
  return trianglesOf(mesh).reduce((sum, corners) => {
    const [a, b, c] = corners.map((corner) => cornerOf(mesh.positions, corner)) as [Vec3, Vec3, Vec3];
    return sum + (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }, 0);
}

export function countOpenEdges(meshes: readonly Mesh[]): number {
  const edges = new Map<string, number>();
  for (const mesh of meshes) {
    for (const corners of trianglesOf(mesh)) {
      const names = corners.map((corner) => nameOf(cornerOf(mesh.positions, corner)));
      if (new Set(names).size < 3) continue;
      names.forEach((from, index) => {
        const to = names[(index + 1) % 3]!;
        const [name, way] = from < to ? [`${from} ${to}`, 1] : [`${to} ${from}`, -1];
        edges.set(name, (edges.get(name) ?? 0) + way);
      });
    }
  }
  return [...edges.values()].filter((count) => count !== 0).length;
}

export function findCoarsestCurve(mesh: Mesh): number {
  let coarsest = 0;
  for (const corners of trianglesOf(mesh)) {
    corners.forEach((from, index) => {
      const to = corners[(index + 1) % 3]!;
      const [a, b] = [from, to].map((corner) => cornerOf(mesh.positions, corner)) as [Vec3, Vec3];
      const [m, n] = [from, to].map((corner) => cornerOf(mesh.normals, corner)) as [Vec3, Vec3];
      const bulge = [0, 1, 2].reduce((sum, axis) => sum + (n[axis]! - m[axis]!) * (b[axis]! - a[axis]!), 0) / 8;
      coarsest = Math.max(coarsest, Math.abs(bulge));
    });
  }
  return coarsest;
}

export function reachOf(parts: readonly MadePart[], axis: number): readonly [low: number, high: number] {
  const along = parts.flatMap(({ positions }) => positions.filter((_, index) => index % 3 === axis));
  return [along.reduce((least, metres) => Math.min(least, metres)), along.reduce((most, metres) => Math.max(most, metres))];
}

export function findFaults(parts: readonly MadePart[], size: readonly (number | null)[]): readonly string[] {
  const glass = parts.filter(({ look }) => look === 'glass').map(({ material }) => material);
  const pane = parts.filter(({ look, material }) => look !== 'hidden' && glass.includes(material));
  const solids = [...parts.filter((part) => !pane.includes(part)).map((part) => [part]), ...(pane.length > 0 ? [pane] : [])];
  return [
    ...size.flatMap((wanted, axis) => {
      if (wanted === null) return [];
      const [low, high] = reachOf(parts, axis);
      const start = axis === 1 ? 0 : -wanted / 2;
      return Math.abs(high - low - wanted) < LOOSEST && Math.abs(low - start) < FARTHEST_START ? [] : [`along axis ${axis} it reaches from ${low} to ${high}, not over ${wanted}`];
    }),
    ...solids.flatMap((solid, index) => [
      ...(countOpenEdges(solid) > 0 ? [`solid ${index} has ${countOpenEdges(solid)} open edges`] : []),
      ...(solid.reduce((sum, part) => sum + volumeOf(part), 0) > 0 ? [] : [`solid ${index} is inside out`]),
    ]),
    ...parts.flatMap((part, index) => (findCoarsestCurve(part) < PIXEL_FROM_HALF_A_METRE ? [] : [`part ${index} is ${findCoarsestCurve(part)} m away from its true curve`])),
  ];
}
