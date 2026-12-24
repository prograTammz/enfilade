import type { PlacedLamp, Shade } from '../home-builder/lamps.ts';
import { cross3, dot3, minus3, type Vec3 } from '../home-builder/surface.ts';
import type { Colour } from './eye.ts';

export interface Glow {
  readonly at: Vec3;
  readonly triangles: Float32Array;
  readonly light: Float32Array;
  readonly dark: Float32Array;
}

export interface Beam {
  readonly depth: number;
  readonly share: number;
}

type FindColour = (material: string) => Colour;
type Triangle = readonly [Vec3, Vec3, Vec3];

const LUMENS = 1000;
const LUX = 1000;
const FLUX = LUMENS / LUX;
const EACH_SIDE = 0.5;
const CLEAR = 0.0015;
const [AROUND, UPWARDS, ROUND] = [12, 6, 32];
const [STEPS, HALVINGS] = [400, 40];
const STRIP_WIDTH = 0.01;
const HIDDEN = 0.002;
const DISC = 0.9;

const add = (a: Vec3, b: Vec3, share = 1): Vec3 => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share];
const lengthOf = (a: Vec3): number => Math.hypot(...a);
const areaOf = ([a, b, c]: Triangle): number => lengthOf(cross3(minus3(b, a), minus3(c, a))) / 2;
const cornerOf = (numbers: Float32Array, corner: number): Vec3 => [numbers[corner * 3]!, numbers[corner * 3 + 1]!, numbers[corner * 3 + 2]!];
const flatten = (triangles: readonly Triangle[]): Float32Array => Float32Array.from(triangles.flat(2));

const glowEvenly = (at: Vec3, triangles: readonly Triangle[], share: number, dark: readonly Triangle[] = []): Glow => {
  const radiance = (FLUX / share) / triangles.reduce((sum, triangle) => sum + areaOf(triangle), 0);
  return { at, triangles: flatten(triangles), light: new Float32Array(triangles.length * 3).fill(radiance), dark: flatten(dark) };
};

function buildBall(at: Vec3, radius: number): readonly Triangle[] {
  const point = (row: number, column: number): Vec3 => {
    const [up, turn] = [(row / UPWARDS) * Math.PI, (column / AROUND) * 2 * Math.PI];
    return add(at, [Math.sin(up) * Math.cos(turn), Math.cos(up), Math.sin(up) * Math.sin(turn)], radius);
  };
  return Array.from({ length: UPWARDS * AROUND }, (_, cell): readonly Triangle[] => {
    const [row, column] = [Math.floor(cell / AROUND), cell % AROUND];
    const [a, b, c, d] = [point(row, column), point(row, column + 1), point(row + 1, column + 1), point(row + 1, column)];
    return [...(row > 0 ? [[a, b, c] as const] : []), ...(row < UPWARDS - 1 ? [[a, c, d] as const] : [])];
  }).flat();
}

function overlap(apart: number): number {
  if (apart <= 1 - DISC) return 1;
  if (apart >= 1 + DISC) return 0;
  const [near, far] = [(apart ** 2 + DISC ** 2 - 1) / (2 * apart), (apart ** 2 + 1 - DISC ** 2) / (2 * apart)];
  return (DISC ** 2 * Math.acos(near / DISC) - near * Math.sqrt(DISC ** 2 - near ** 2) + Math.acos(far) - far * Math.sqrt(1 - far ** 2)) / (Math.PI * DISC ** 2);
}

export const shineAt = (depth: number, angle: number): number => Math.cos(angle) * overlap(depth * Math.tan(angle));

export function aimBeam(degrees: number): Beam {
  const edge = (degrees * Math.PI) / 360;
  let [short, long] = [0, 2 / Math.tan(edge)];
  for (let step = 0; step < HALVINGS; step += 1) {
    const middle = (short + long) / 2;
    if (shineAt(middle, edge) > 0.5) short = middle;
    else long = middle;
  }
  const width = Math.PI / 2 / STEPS;
  const share = Array.from({ length: STEPS }, (_, step) => (step + 0.5) * width).reduce((sum, angle) => sum + shineAt(short, angle) * 2 * Math.PI * Math.sin(angle) * width, 0);
  return { depth: short, share };
}

function buildSpot([x, y, z]: Vec3, radius: number, degrees: number): Glow {
  const { depth, share } = aimBeam(degrees);
  const [top, middle] = [y - HIDDEN, [x, y - HIDDEN, z] as const];
  const ring = (height: number, index: number, wide = radius): Vec3 => {
    const turn = (index / ROUND) * 2 * Math.PI;
    return [x + Math.cos(turn) * wide, height, z + Math.sin(turn) * wide];
  };
  const [disc, tube]: [Triangle[], Triangle[]] = [[], []];
  for (let index = 0; index < ROUND; index += 1) {
    const [a, b, c, d] = [ring(top, index), ring(top, index + 1), ring(top - depth * radius, index + 1), ring(top - depth * radius, index)];
    disc.push([middle, ring(top, index, radius * DISC), ring(top, index + 1, radius * DISC)]);
    if (depth > 0) tube.push([a, b, c], [a, c, d]);
  }
  return glowEvenly([x, y, z], disc, share, tube);
}

function buildStrip([x, y, z]: Vec3, length: number, degrees: number): Glow {
  const turn = (degrees * Math.PI) / 180;
  const [along, across] = [[Math.cos(turn) * length / 2, Math.sin(turn) * length / 2], [-Math.sin(turn) * STRIP_WIDTH / 2, Math.cos(turn) * STRIP_WIDTH / 2]] as const;
  const [a, b, c, d] = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([far, side]): Vec3 => [x + along[0]! * far + across[0]! * side, y - HIDDEN, z + along[1]! * far + across[1]! * side]) as [Vec3, Vec3, Vec3, Vec3];
  return glowEvenly([x, y, z], [[a, b, c], [a, c, d]], Math.PI);
}

export const clothLight = (bulb: Vec3, place: Vec3, facing: Vec3): number => {
  const way = minus3(place, bulb);
  const far = lengthOf(way);
  return (Math.abs(dot3(way, facing) / far) * FLUX * EACH_SIDE) / (4 * Math.PI * far ** 2 * Math.PI);
};

function buildShade({ positions, normals, indices, material }: Shade, bulb: Vec3, colourOf: FindColour): Glow {
  const [triangles, light]: [Triangle[], number[]] = [[], []];
  const colour = colourOf(material);
  for (let first = 0; first < indices.length; first += 3) {
    const corners = [0, 1, 2].map((step) => indices[first + step]!) as [number, number, number];
    const triangle = corners.map((corner) => add(cornerOf(positions, corner), cornerOf(normals, corner), CLEAR)) as unknown as Triangle;
    const cloth = corners.reduce((sum, corner) => sum + clothLight(bulb, cornerOf(positions, corner), cornerOf(normals, corner)), 0) / 3;
    triangles.push(triangle);
    light.push(...colour.map((part) => part * cloth));
  }
  return { at: bulb, triangles: flatten(triangles), light: Float32Array.from(light), dark: new Float32Array() };
}

export function findGlows({ lamp: { beam, length, turn = 0 }, at, radius, shades }: PlacedLamp, colourOf: FindColour): readonly Glow[] {
  if (beam !== undefined) return [buildSpot(at, radius, beam)];
  if (length !== undefined) return [buildStrip(at, length, turn)];
  return [glowEvenly(at, buildBall(at, radius), Math.PI), ...shades.map((shade) => buildShade(shade, at, colourOf))];
}
