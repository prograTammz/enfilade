import { ShapeUtils, Vector2 } from 'three/webgpu';
import { lengthOf } from '../scene-contract/length.ts';

export type Vec3 = readonly [x: number, y: number, z: number];
export type Flat = readonly [across: number, up: number];
export type Part = 'floor' | 'ceiling' | 'wall' | 'reveal' | 'outside' | 'door';

export interface Frame {
  readonly origin: Vec3;
  readonly across: Vec3;
  readonly up: Vec3;
  readonly normal: Vec3;
}

export interface Surface {
  readonly id: string;
  readonly part: Part;
  readonly room: string;
  readonly finish: string;
  readonly frame: Frame;
  readonly corners: readonly Vec3[];
}

export interface Rectangle {
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
}

const TINY = 1e-5;

export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const minus3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const toFlat = ({ origin, across, up }: Frame, corner: Vec3): Flat => [dot3(minus3(corner, origin), across), dot3(minus3(corner, origin), up)];

const toSpace = ({ origin, across, up }: Frame, [u, v]: Flat): Vec3 => [origin[0] + across[0] * u + up[0] * v, origin[1] + across[1] * u + up[1] * v, origin[2] + across[2] * u + up[2] * v];

function faceOutward(frame: Frame, flat: readonly Flat[]): readonly Vec3[] {
  const mirrored = dot3(cross3(frame.across, frame.up), frame.normal) < 0;
  return Array.from({ length: flat.length / 3 }, (_, index) => flat.slice(index * 3, index * 3 + 3)).flatMap(([a, b, c]) => {
    const clockwise = (b![0] - a![0]) * (c![1] - a![1]) - (b![1] - a![1]) * (c![0] - a![0]) < 0;
    return (clockwise === mirrored ? [a!, b!, c!] : [a!, c!, b!]).map((corner) => toSpace(frame, corner));
  });
}

export function fillOutline(frame: Frame, outline: readonly Flat[]): readonly Vec3[] {
  const points = outline.map(([u, v]) => new Vector2(u, v));
  return faceOutward(frame, ShapeUtils.triangulateShape(points, []).flatMap((triangle) => triangle.map((index) => outline[index]!)));
}

export function fillAround(frame: Frame, { left, right, low, high }: Rectangle, holes: readonly Rectangle[]): readonly Vec3[] {
  const stops = (ends: readonly number[], least: number, most: number): readonly number[] =>
    [least, ...ends.filter((end) => end > least + TINY && end < most - TINY).toSorted((a, b) => a - b), most].filter((stop, index, all) => index === 0 || stop - all[index - 1]! > TINY);
  const columns = stops(holes.flatMap((hole) => [hole.left, hole.right]), left, right);
  const rows = stops(holes.flatMap((hole) => [hole.low, hole.high]), low, high);
  const isOpen = (u: number, v: number): boolean => holes.some((hole) => u > hole.left && u < hole.right && v > hole.low && v < hole.high);
  const flat = columns.slice(1).flatMap((u1, column) =>
    rows.slice(1).flatMap((v1, row): readonly Flat[] => {
      const [u0, v0] = [columns[column]!, rows[row]!];
      return isOpen((u0 + u1) / 2, (v0 + v1) / 2) ? [] : [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
    }),
  );
  return faceOutward(frame, flat);
}

function findBetween(from: Vec3, to: Vec3, points: readonly Vec3[]): Vec3 | undefined {
  const way = minus3(to, from);
  const length = lengthOf(...way);
  return points.find((point) => {
    const reach = dot3(minus3(point, from), way) / length;
    if (reach <= TINY * 10 || reach >= length - TINY * 10) return false;
    return lengthOf(...cross3(minus3(point, from), way)) / length < TINY;
  });
}

export function joinSeams(surfaces: readonly Surface[]): readonly Surface[] {
  const points = [...new Map(surfaces.flatMap(({ corners }) => corners).map((corner) => [corner.map((part) => Math.round(part / TINY)).join(), corner])).values()];
  return surfaces.map((surface) => {
    const waiting = Array.from({ length: surface.corners.length / 3 }, (_, index) => surface.corners.slice(index * 3, index * 3 + 3));
    const done: Vec3[] = [];
    for (let triangle = waiting.pop(); triangle; triangle = waiting.pop()) {
      const [a, b, c] = triangle as [Vec3, Vec3, Vec3];
      const turns = [[a, b, c], [b, c, a], [c, a, b]] as const;
      const split = turns.map(([from, to, tip]) => ({ from, to, tip, middle: findBetween(from, to, points) })).find(({ middle }) => middle);
      if (split) waiting.push([split.from, split.middle!, split.tip], [split.middle!, split.to, split.tip]);
      else done.push(a, b, c);
    }
    return { ...surface, corners: done };
  });
}
