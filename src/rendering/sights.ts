import type { Building } from '../home-builder/build-home.ts';
import type { LightLayout } from '../home-builder/light-layout.ts';
import { toFlat, type Flat, type Surface, type Vec3 } from '../home-builder/surface.ts';
import { unpackColour } from './light-file.ts';

export type Colour = readonly [red: number, green: number, blue: number];

export interface Sight {
  readonly at: Vec3;
  readonly facing: Vec3;
  readonly area: number;
  readonly isWindow: boolean;
}

export interface Sights {
  readonly all: readonly Sight[];
  lightFrom(texels: Uint32Array): readonly Colour[];
}

interface Cell {
  readonly sight: Sight;
  readonly spots: readonly number[];
}

const CELL = 1;
const SAMPLES = 8;
const MARGIN = 2;
const INSIDE: readonly Surface['part'][] = ['floor', 'ceiling', 'wall'];

function averageOf(texels: Uint32Array, spots: readonly number[]): Colour {
  let [red, green, blue, count] = [0, 0, 0, 0];
  for (const spot of spots) {
    if (texels[spot] === 0) continue;
    const [r, g, b] = unpackColour(texels[spot]!);
    [red, green, blue, count] = [red + r, green + g, blue + b, count + 1];
  }
  return count === 0 ? [0, 0, 0] : [red / count, green / count, blue / count];
}

function isCovered([u, v]: Flat, corners: readonly Flat[]): boolean {
  const sideOf = (a: Flat, b: Flat): number => (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]);
  for (let first = 0; first < corners.length; first += 3) {
    const [a, b, c] = [corners[first]!, corners[first + 1]!, corners[first + 2]!];
    const sides = [sideOf(a, b), sideOf(b, c), sideOf(c, a)];
    if (sides.every((side) => side >= 0) || sides.every((side) => side <= 0)) return true;
  }
  return false;
}

function splitSurface({ id, frame: { origin, across, up, normal }, corners, frame }: Surface, { size, places }: LightLayout): readonly Cell[] {
  const { x, y, width, height, texelsPerMetre, from } = places.get(id)!;
  const flat = corners.map((corner) => toFlat(frame, corner));
  const [wide, high] = [width, height].map((texels) => (texels - 1 - MARGIN * 2) / texelsPerMetre) as [number, number];
  const [columns, rows] = [Math.ceil(wide / CELL), Math.ceil(high / CELL)];
  return Array.from({ length: columns * rows }, (_, cell): Cell | null => {
    const steps = Array.from({ length: SAMPLES * SAMPLES }, (_, sample): Flat => [
      (((cell % columns) + ((sample % SAMPLES) + 0.5) / SAMPLES) * wide) / columns,
      ((Math.floor(cell / columns) + (Math.floor(sample / SAMPLES) + 0.5) / SAMPLES) * high) / rows,
    ]).filter(([u, v]) => isCovered([from[0] + u, from[1] + v], flat));
    if (steps.length === 0) return null;
    const [u, v] = [0, 1].map((axis) => from[axis as 0 | 1] + steps.reduce((sum, step) => sum + step[axis as 0 | 1], 0) / steps.length) as [number, number];
    const at = [0, 1, 2].map((axis) => origin[axis]! + across[axis]! * u + up[axis]! * v) as unknown as Vec3;
    const spots = steps.map(([left, low]) => (y + MARGIN + Math.round(low * texelsPerMetre)) * size + x + MARGIN + Math.round(left * texelsPerMetre));
    return { sight: { at, facing: normal, area: ((wide / columns) * (high / rows) * steps.length) / SAMPLES ** 2, isWindow: false }, spots };
  }).filter((cell) => cell !== null);
}

export function listSights(room: string, { surfaces, holes }: Building, layout: LightLayout): Sights {
  const split = (wanted: (surface: Surface) => boolean): readonly Cell[] => surfaces.filter(wanted).flatMap((surface) => splitSurface(surface, layout));
  const inside = split((surface) => surface.room === room && INSIDE.includes(surface.part));
  const outside = split(({ part }) => part === 'outside').flatMap(({ spots }) => spots);
  const windows = holes.filter(({ opening, room: { id } }) => opening.kind === 'window' && id === room).map(({ near: [a, b], far: [c], low, high }): Sight => {
    const inward = [a[0] - c[0], a[1] - c[1]] as const;
    const deep = Math.hypot(...inward);
    return { at: [(a[0] + b[0]) / 2, (low + high) / 2, (a[1] + b[1]) / 2], facing: [inward[0] / deep, 0, inward[1] / deep], area: Math.hypot(b[0] - a[0], b[1] - a[1]) * (high - low), isWindow: true };
  });
  return {
    all: [...inside.map(({ sight }) => sight), ...windows],
    lightFrom(texels) {
      const beyond = averageOf(texels, outside);
      return [...inside.map(({ spots }) => averageOf(texels, spots)), ...windows.map(() => beyond)];
    },
  };
}

export function averageLight(sights: readonly Sight[], lights: readonly Colour[]): Colour {
  let [red, green, blue, total] = [0, 0, 0, 0];
  sights.forEach(({ area, isWindow }, index) => {
    if (isWindow) return;
    const [r, g, b] = lights[index]!;
    [red, green, blue, total] = [red + r * area, green + g * area, blue + b * area, total + area];
  });
  return total === 0 ? [0, 0, 0] : [red / total, green / total, blue / total];
}
