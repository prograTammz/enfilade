import { describe, expect, test } from 'vitest';
import { shapeOfBoxes, type Box } from './box-shape.ts';
import { buildColumns, type Columns, type Span } from './columns.ts';

const spansAt = ({ cell, wide, deep, spans }: Columns, x: number, z: number): readonly Span[] => spans[Math.floor(z / cell + deep / 2) * wide + Math.floor(x / cell + wide / 2)]!;

const TABLE: readonly Box[] = [
  [-0.6, 0.6, 0.71, 0.75, -0.4, 0.4],
  [-0.6, -0.55, 0, 0.71, -0.4, -0.35],
  [0.55, 0.6, 0, 0.71, -0.4, -0.35],
  [-0.6, -0.55, 0, 0.71, 0.35, 0.4],
  [0.55, 0.6, 0, 0.71, 0.35, 0.4],
];

describe('columns', () => {
  test('keep the free space under a table, and its exact height', () => {
    const columns = buildColumns(shapeOfBoxes(TABLE));
    expect([columns.wide, columns.deep]).toEqual([120, 80]);
    const [[low, high], ...rest] = spansAt(columns, 0.013, 0.021) as [Span, ...Span[]];
    expect(rest).toEqual([]);
    expect(low).toBeCloseTo(0.71, 5);
    expect(high).toBeCloseTo(0.75, 5);
  });

  test('join a leg to the top that rests on it', () => {
    const [span, ...rest] = spansAt(buildColumns(shapeOfBoxes(TABLE)), 0.577, 0.377);
    expect(rest).toEqual([]);
    expect(span![0]).toBeCloseTo(0, 5);
    expect(span![1]).toBeCloseTo(0.75, 5);
  });

  test('remember the exact outline and height', () => {
    const { outline, top } = buildColumns(shapeOfBoxes(TABLE));
    expect(top).toBeCloseTo(0.75, 5);
    expect(outline.map((corner) => corner.map((part) => Number(part.toFixed(4))))).toEqual([[-0.6, -0.4], [0.6, -0.4], [0.6, 0.4], [-0.6, 0.4]]);
  });

  test('keep every board of a shelf apart', () => {
    const boards = [0.1, 0.5, 0.9].map((height): Box => [-0.5, 0.5, height, height + 0.02, -0.15, 0.15]);
    const tops = spansAt(buildColumns(shapeOfBoxes(boards)), 0.21, 0.04).map(([, high]) => high);
    expect(tops.map((top) => Number(top.toFixed(4)))).toEqual([0.12, 0.52, 0.92]);
  });

  test('fill things that lie inside each other', () => {
    const spans = spansAt(buildColumns(shapeOfBoxes([[-0.2, 0.2, 0, 0.4, -0.2, 0.2], [-0.1, 0.1, 0.1, 0.3, -0.1, 0.1]])), 0.02, 0.02);
    expect(spans).toHaveLength(1);
    expect(spans[0]![1]).toBeCloseTo(0.4, 5);
  });

  test('give a sheet of cloth hardly any thickness, whichever side faces up', () => {
    const positions = new Float32Array([-0.5, 0.8, -0.5, 0.5, 0.8, -0.5, 0.5, 0.8, 0.5, -0.5, 0.8, 0.5]);
    for (const indices of [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]]) {
      const [[low, high], ...rest] = spansAt(buildColumns({ positions, indices: new Uint32Array(indices) }), 0.1, 0.2) as [Span, ...Span[]];
      expect(rest).toEqual([]);
      expect(high - low).toBeLessThan(0.003);
      expect(low).toBeGreaterThan(0.79);
    }
  });
});
