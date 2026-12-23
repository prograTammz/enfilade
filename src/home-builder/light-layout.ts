import type { Building } from './build-home.ts';
import { toFlat, type Flat, type Surface, type Vec3 } from './surface.ts';

export const LIGHT_SIZE = 1024;

const MARGIN = 2;
const OUTSIDE_SHARE = 0.25;

export interface LightPlace {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly texelsPerMetre: number;
  readonly from: Flat;
}

export interface LightLayout {
  readonly size: number;
  readonly texelsPerMetre: number;
  readonly places: ReadonlyMap<string, LightPlace>;
}

interface Bounds {
  readonly id: string;
  readonly from: Flat;
  readonly wide: number;
  readonly high: number;
  readonly share: number;
}

function measure({ id, part, frame, corners }: Surface): Bounds {
  const flat = corners.map((corner) => toFlat(frame, corner));
  const across = flat.map(([u]) => u);
  const up = flat.map(([, v]) => v);
  const from: Flat = [Math.min(...across), Math.min(...up)];
  return { id, from, wide: Math.max(...across) - from[0], high: Math.max(...up) - from[1], share: part === 'outside' ? OUTSIDE_SHARE : 1 };
}

function pack(bounds: readonly Bounds[], size: number, density: number): ReadonlyMap<string, LightPlace> | null {
  const boxes = bounds
    .map(({ id, from, wide, high, share }) => {
      const texelsPerMetre = density * share;
      const texels = (metres: number): number => Math.ceil(metres * texelsPerMetre) + 1 + MARGIN * 2;
      return { id, from, texelsPerMetre, width: texels(wide), height: texels(high) };
    })
    .toSorted((a, b) => b.height - a.height || b.width - a.width);
  const places = new Map<string, LightPlace>();
  let [x, y, row] = [0, 0, 0];
  for (const { id, ...box } of boxes) {
    if (box.width > size) return null;
    if (x + box.width > size) [x, y, row] = [0, y + row, 0];
    if (y + box.height > size) return null;
    places.set(id, { ...box, x, y });
    x += box.width;
    row = Math.max(row, box.height);
  }
  return places;
}

export function layOutLight(surfaces: readonly Surface[], size: number): LightLayout {
  const bounds = surfaces.map(measure);
  let [least, most] = [0, size];
  let places = pack(bounds, size, least);
  if (!places) throw new Error(`${surfaces.length} surfaces do not fit in a light map of ${size} texels`);
  for (let step = 0; step < 24; step += 1) {
    const middle = (least + most) / 2;
    const tried = pack(bounds, size, middle);
    if (tried) [least, places] = [middle, tried];
    else most = middle;
  }
  return { size, texelsPerMetre: least, places };
}

export const facesOf = ({ surfaces, leaves }: Building): readonly Surface[] => [...surfaces, ...leaves.flatMap(({ front, back }) => [front, back])];

export function lightCoordinates({ frame, id }: Surface, { size, places }: LightLayout, corner: Vec3): Flat {
  const { x, y, from, texelsPerMetre } = places.get(id)!;
  const [u, v] = toFlat(frame, corner);
  return [(x + MARGIN + 0.5 + (u - from[0]) * texelsPerMetre) / size, (y + MARGIN + 0.5 + (v - from[1]) * texelsPerMetre) / size];
}
