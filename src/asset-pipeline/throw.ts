import type { Span } from '../home-builder/columns.ts';
import { cellCentre, spansAt, type PlacedItem } from '../home-builder/items.ts';
import { createNoise } from '../home-builder/seeded.ts';
import type { Item, Throw } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { dropCloth } from './cloth.ts';
import { buildSheet, type MadePart } from './made-shape.ts';

const SPACING = 0.025;
const GAP = 0.009;
const THICKNESS = 0.006;

export function makeThrow({ width, depth, material }: Throw, { id, at, turn }: Item, onto: PlacedItem): readonly MadePart[] {
  const [cos, sin] = wayOf(turn);
  const solidBelow = (x: number, z: number): readonly Span[] => {
    const top = spansAt(onto, [at[0] + cos * x - sin * z, at[1] + sin * x + cos * z]).at(-1);
    return top ? [[-1, top[1]]] : [];
  };
  const reach = Math.sqrt(width * width + depth * depth) / 2;
  const { wide, spans: all } = onto.columns;
  const highest = all.reduce((most, own, index) => {
    const [x, z] = cellCentre(onto, index % wide, Math.floor(index / wide));
    return own.length > 0 && (x - at[0]) ** 2 + (z - at[1]) ** 2 < reach * reach ? Math.max(most, own.at(-1)![1]) : most;
  }, 0);
  const { columns, rows, positions } = dropCloth(width, depth, SPACING, GAP, highest + 0.04, solidBelow, createNoise(id));
  const pointAt = (column: number, row: number, out: number) => {
    const first = (row * columns + column) * 3;
    return [0, 1, 2].map((axis) => positions[first + axis]! + (out === 0 ? 0 : out * inner.normals[first + axis]!)) as [number, number, number];
  };
  const placeAt = (column: number, row: number) => [column * SPACING, row * SPACING] as const;
  const inner: MadePart = buildSheet(material, columns, rows, (column, row) => pointAt(column, row, 0), placeAt);
  const outer = buildSheet(material, columns, rows, (column, row) => pointAt(column, row, THICKNESS), placeAt);
  const under: MadePart = { ...inner, normals: inner.normals.map((part) => -part), indices: inner.indices.flatMap((_, index, all) => (index % 3 === 0 ? [all[index]!, all[index + 2]!, all[index + 1]!] : [])) };
  const rim = [
    ...Array.from({ length: columns }, (_, column) => [column, 0] as const),
    ...Array.from({ length: rows - 1 }, (_, row) => [columns - 1, row + 1] as const),
    ...Array.from({ length: columns - 1 }, (_, column) => [columns - 2 - column, rows - 1] as const),
    ...Array.from({ length: rows - 1 }, (_, row) => [0, rows - 2 - row] as const),
  ];
  const hem = buildSheet(material, rim.length, 2, (index, side) => pointAt(...rim[index]!, side * THICKNESS), (index, side) => [index * SPACING, side * THICKNESS]);
  return [outer, under, hem];
}
