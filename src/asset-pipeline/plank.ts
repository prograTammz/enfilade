import type { Flat, Vec3 } from '../home-builder/surface.ts';
import { wayOf } from '../scene-contract/turn.ts';
import type { MadePart } from './made-shape.ts';

export type Axis = 0 | 1 | 2;

const SIGNS = [-1, 1] as const;

export function buildPlank(material: string, low: Vec3, high: Vec3, edge: number, grain: Axis, offset: Flat = [0, 0]): MadePart {
  const [positions, normals, places, indices]: [number[], number[], number[], number[]] = [[], [], [], []];
  const known = new Map<string, number>();
  const cornerOn = (face: Axis, signs: Vec3): number => {
    const key = `${face} ${signs.join()}`;
    const found = known.get(key);
    if (found !== undefined) return found;
    const point = signs.map((sign, axis) => (sign > 0 ? high[axis]! : low[axis]!) - (axis === face ? 0 : sign * edge));
    const [across, along] = ([0, 1, 2] as const).filter((axis) => axis !== face).toSorted((a, b) => Number(a === grain) - Number(b === grain)) as [Axis, Axis];
    positions.push(...point);
    normals.push(...signs.map((sign, axis) => (axis === face ? sign : 0)));
    places.push(point[across]! + offset[0], point[along]! + offset[1]);
    known.set(key, known.size);
    return known.size - 1;
  };
  const add = (corners: readonly number[]): void => {
    const [a, b, c] = corners.map((corner) => positions.slice(corner * 3, corner * 3 + 3)) as [number[], number[], number[]];
    const outward = [0, 1, 2].map((axis) => corners.slice(0, 3).reduce((sum, corner) => sum + normals[corner * 3 + axis]!, 0));
    const [ab, ac] = [b, c].map((end) => end.map((part, axis) => part - a[axis]!)) as [number[], number[]];
    const facing = [ab[1]! * ac[2]! - ab[2]! * ac[1]!, ab[2]! * ac[0]! - ab[0]! * ac[2]!, ab[0]! * ac[1]! - ab[1]! * ac[0]!].reduce((sum, part, axis) => sum + part * outward[axis]!, 0);
    const ordered = facing > 0 ? corners : corners.toReversed();
    for (let next = 2; next < ordered.length; next += 1) indices.push(ordered[0]!, ordered[next - 1]!, ordered[next]!);
  };
  const signsWith = (parts: readonly (readonly [Axis, number])[]): Vec3 => {
    const signs: [number, number, number] = [0, 0, 0];
    for (const [axis, sign] of parts) signs[axis] = sign;
    return signs;
  };
  for (const face of [0, 1, 2] as const) {
    const [b, c] = ([0, 1, 2] as const).filter((axis) => axis !== face) as [Axis, Axis];
    for (const side of SIGNS) add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([atB, atC]) => cornerOn(face, signsWith([[face, side], [b, atB!], [c, atC!]]))));
    if (edge === 0) continue;
    for (const atB of SIGNS) for (const atC of SIGNS) {
      const [from, to] = SIGNS.map((side) => signsWith([[face, side], [b, atB], [c, atC]])) as [Vec3, Vec3];
      add([cornerOn(b, from), cornerOn(b, to), cornerOn(c, to), cornerOn(c, from)]);
    }
  }
  if (edge > 0) for (const x of SIGNS) for (const y of SIGNS) for (const z of SIGNS) add(([0, 1, 2] as const).map((face) => cornerOn(face, [x, y, z])));
  return { material, positions, normals, places, indices };
}

export function tilt(part: MadePart, degrees: number, [, middleY, middleZ]: Vec3): MadePart {
  const [cos, sin] = wayOf(degrees);
  const turn = (values: readonly number[], y: number, z: number): readonly number[] =>
    values.map((value, index) => {
      if (index % 3 === 0) return value;
      const first = index - (index % 3);
      const [up, deep] = [values[first + 1]! - y, values[first + 2]! - z];
      return index % 3 === 1 ? y + up * cos - deep * sin : z + up * sin + deep * cos;
    });
  return { ...part, positions: turn(part.positions, middleY, middleZ), normals: turn(part.normals, 0, 0) };
}
