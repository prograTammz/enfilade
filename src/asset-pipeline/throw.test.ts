import { describe, expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from '../home-builder/box-shape.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems, spansAt } from '../home-builder/items.ts';
import type { Item } from '../scene-contract/home.ts';
import { openWorkshop } from './make.ts';

const SOFA = buildColumns(
  shapeOfBoxes([
    [-0.9, 0.9, 0.2, 0.36, -0.4, 0.38],
    [-0.9, 0.9, 0.36, 0.42, -0.4, 0.45],
    [-0.95, 0.95, 0.36, 0.85, -0.45, -0.25],
    ...[-1, 0.8].flatMap((left): Box[] => [[left + 0.05, left + 0.15, 0.2, 0.55, -0.25, 0.38], [left, left + 0.2, 0.55, 0.62, -0.25, 0.45]]),
  ]),
);
const ITEMS: readonly Item[] = [
  { id: 'sofa', model: 'sofa', room: 'room', at: [3, 2], turn: 30 },
  { id: 'throw', make: { kind: 'throw', width: 1.1, depth: 1.5, material: 'wool' }, room: 'room', at: [3.3, 2.2], turn: 40, on: 'sofa' },
];

function drape() {
  const workshop = openWorkshop(new Map([['sofa', SOFA]]));
  const placed = placeItems(ITEMS, workshop.shapeOf);
  return { sofa: placed[0]!, placed: placed[1]!, parts: workshop.made.get('throw')! };
}

describe('a throw on a sofa', () => {
  const { sofa, placed, parts } = drape();
  const [cos, sin] = placed.way;
  const corners = (part: (typeof parts)[number]) => Array.from({ length: part.positions.length / 3 }, (_, index) => part.positions.slice(index * 3, index * 3 + 3) as [number, number, number]);
  const blockAt = (x: number, y: number, z: number) => {
    const top = spansAt(sofa, [placed.item.at[0] + cos * x - sin * z, placed.item.at[1] + sin * x + cos * z]).at(-1)?.[1];
    return top !== undefined && y < top ? top : null;
  };
  const depthIn = ([x, y, z]: readonly [number, number, number]): number => {
    const top = blockAt(x, y, z);
    if (top === null) return 0;
    const isFreeWithin = (distance: number): boolean => Array.from({ length: 16 }, (_, step) => (step * Math.PI) / 8).some((angle) => blockAt(x + Math.cos(angle) * distance, y, z + Math.sin(angle) * distance) === null);
    const sideways = [0.002, 0.004, 0.006, 0.008, 0.01, 0.015, 0.02].find(isFreeWithin) ?? 0.03;
    return Math.min(top - y, sideways);
  };

  test('nothing of the sofa pokes through it or shows below it, also between its threads', () => {
    let deepest = 0;
    for (const part of parts.slice(0, 1)) {
      const points = corners(part);
      for (let first = 0; first < part.indices.length; first += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) => points[part.indices[first + corner]!]!) as [[number, number, number], [number, number, number], [number, number, number]];
        for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0], [0.5, 0.5], [0, 0.5]] as const) deepest = Math.max(deepest, depthIn([0, 1, 2].map((axis) => a[axis]! + (b[axis]! - a[axis]!) * u + (c[axis]! - a[axis]!) * v) as [number, number, number]));
      }
    }
    expect(deepest).toBeLessThanOrEqual(0.004);
  });

  test('it lies on the back and on the seat, and hangs over the edge', () => {
    const heights = corners(parts[0]!).map(([, y]) => y);
    const share = (low: number, high: number): number => heights.filter((height) => height > low && height < high).length / heights.length;
    expect(share(0.84, 0.95)).toBeGreaterThan(0.03);
    expect(share(0.42, 0.47)).toBeGreaterThan(0.2);
    expect(share(0, 0.4)).toBeGreaterThan(0.03);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
  });

  test('keeps its size: threads stretch by less than a tenth on average', () => {
    const points = corners(parts[1]!);
    const columns = Math.round(1.1 / 0.025) + 1;
    const lengths = points.flatMap((point, index) => (index % columns === columns - 1 ? [] : [Math.hypot(...point.map((part, axis) => part - points[index + 1]![axis]!))]));
    expect(Math.abs(lengths.reduce((sum, length) => sum + length, 0) / lengths.length / 0.025 - 1)).toBeLessThan(0.1);
  });

  test('bends softly: hardly any thread turns sharply into the next', () => {
    const points = corners(parts[0]!);
    const columns = Math.round(1.1 / 0.025) + 1;
    const turnAt = (index: number, step: number): number => {
      const [before, here, after] = [points[index - step]!, points[index]!, points[index + step]!];
      const [into, out] = [here.map((part, axis) => part - before[axis]!), after.map((part, axis) => part - here[axis]!)] as const;
      return (Math.acos(Math.min(into.reduce((sum, part, axis) => sum + part * out[axis]!, 0) / (Math.hypot(...into) * Math.hypot(...out)), 1)) * 180) / Math.PI;
    };
    const turns = points.flatMap((_, index) => [
      ...(index % columns > 0 && index % columns < columns - 1 ? [turnAt(index, 1)] : []),
      ...(index >= columns && index < points.length - columns ? [turnAt(index, columns)] : []),
    ]);
    const sorted = turns.toSorted((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length * 0.95)]!).toBeLessThan(40);
    expect(sorted[Math.floor(sorted.length * 0.99)]!).toBeLessThan(60);
  });

  test('falls the same way every time', () => expect(drape().parts).toEqual(parts));
});
