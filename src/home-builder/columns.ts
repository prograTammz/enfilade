import type { Point } from '../scene-contract/home.ts';
import type { Shape } from './model-shape.ts';

export type Span = readonly [low: number, high: number];

export interface Columns {
  readonly cell: number;
  readonly wide: number;
  readonly deep: number;
  readonly spans: readonly (readonly Span[])[];
  readonly outline: readonly Point[];
  readonly top: number;
}

export const CELL = 0.01;
const SHEET = 0.002;
const SAME = 0.0005;

interface Crossing {
  readonly height: number;
  readonly isTop: boolean;
}

function toSpans(crossings: readonly Crossing[]): readonly Span[] {
  const open: number[] = [];
  const spans: Span[] = [];
  let previous: Crossing | null = null;
  for (const crossing of crossings.toSorted((a, b) => b.height - a.height || Number(b.isTop) - Number(a.isTop))) {
    if (previous && previous.isTop === crossing.isTop && previous.height - crossing.height < SAME) continue;
    previous = crossing;
    if (crossing.isTop) open.push(crossing.height);
    else spans.push([crossing.height, open.pop() ?? crossing.height + SHEET]);
  }
  spans.push(...open.map((height): Span => [height - SHEET, height]));
  return spans.toSorted((a, b) => a[0] - b[0]).reduce<Span[]>((joined, span) => {
    const last = joined.at(-1);
    if (last && span[0] <= last[1] + SAME) joined[joined.length - 1] = [last[0], Math.max(last[1], span[1])];
    else joined.push(span);
    return joined;
  }, []);
}

export function wrapAround(points: readonly Point[]): readonly Point[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (ordered: readonly Point[]): readonly Point[] => {
    const kept: Point[] = [];
    for (const point of ordered) {
      while (kept.length > 1) {
        const [a, b] = [kept.at(-2)!, kept.at(-1)!];
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break;
        kept.pop();
      }
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

export function buildColumns({ positions, indices }: Shape, cell = CELL): Columns {
  let [farX, farZ, top] = [0, 0, 0];
  const places: Point[] = [];
  for (let index = 0; index < positions.length; index += 3) {
    farX = Math.max(farX, Math.abs(positions[index]!));
    farZ = Math.max(farZ, Math.abs(positions[index + 2]!));
    top = Math.max(top, positions[index + 1]!);
    places.push([positions[index]!, positions[index + 2]!]);
  }
  const [wide, deep] = [farX, farZ].map((far) => Math.max(Math.ceil((far * 2) / cell - 1e-3), 1)) as [number, number];
  const crossings: Crossing[][] = Array.from({ length: wide * deep }, () => []);
  const at = (vertex: number, axis: 0 | 1 | 2): number => positions[indices[vertex]! * 3 + axis]!;
  const column = (x: number): number => x / cell + wide / 2 - 0.5;
  const row = (z: number): number => z / cell + deep / 2 - 0.5;
  for (let first = 0; first < indices.length; first += 3) {
    const [ax, bx, cx] = [column(at(first, 0)), column(at(first + 1, 0)), column(at(first + 2, 0))];
    const [az, bz, cz] = [row(at(first, 2)), row(at(first + 1, 2)), row(at(first + 2, 2))];
    const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (Math.abs(area) < 1e-9) continue;
    const [ay, by, cy] = [at(first, 1), at(first + 1, 1), at(first + 2, 1)];
    for (let z = Math.max(Math.ceil(Math.min(az, bz, cz)), 0); z <= Math.min(Math.floor(Math.max(az, bz, cz)), deep - 1); z += 1) {
      for (let x = Math.max(Math.ceil(Math.min(ax, bx, cx)), 0); x <= Math.min(Math.floor(Math.max(ax, bx, cx)), wide - 1); x += 1) {
        const toB = ((z - az) * (cx - ax) - (x - ax) * (cz - az)) / area;
        const toC = ((bz - az) * (x - ax) - (bx - ax) * (z - az)) / area;
        if (toB < -1e-9 || toC < -1e-9 || toB + toC > 1 + 1e-9) continue;
        crossings[z * wide + x]!.push({ height: ay + (by - ay) * toB + (cy - ay) * toC, isTop: area > 0 });
      }
    }
  }
  return { cell, wide, deep, spans: crossings.map(toSpans), outline: wrapAround(places), top };
}
