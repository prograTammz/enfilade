import { describe, expect, test } from 'vitest';
import { buildColumns } from '../home-builder/columns.ts';
import type { Rug } from '../scene-contract/home.ts';
import { toShape } from './made-shape.ts';
import { makeRug } from './rug.ts';

const RUG: Rug = { kind: 'rug', width: 2.4, depth: 1.7, thickness: 0.022, material: 'wool' };

describe('a rug', () => {
  const [top] = makeRug(RUG, 'rug');
  const { spans, top: highest, wide, deep, outline } = buildColumns(toShape(makeRug(RUG, 'rug')));

  test('has the size and thickness that were asked for', () => {
    const reach = (axis: 0 | 1): number => Math.max(...outline.map((corner) => corner[axis])) - Math.min(...outline.map((corner) => corner[axis]));
    expect(Math.abs(reach(0) - 2.4)).toBeLessThan(0.025);
    expect(Math.abs(reach(1) - 1.7)).toBeLessThan(0.025);
    expect(highest).toBeGreaterThan(0.022);
    expect(highest).toBeLessThan(0.0265);
  });

  test('lies on the floor, rounds off at its edges and is uneven in between', () => {
    const [middle, edge] = [spans[Math.floor(deep / 2) * wide + Math.floor(wide / 2)]!, spans[Math.floor(deep / 2) * wide + 1]!];
    expect(middle).toHaveLength(1);
    expect(middle[0]![0]).toBeCloseTo(0, 5);
    expect(edge.at(-1)![1]).toBeLessThan(middle[0]![1]);
    const inner = spans.filter((_, index) => index % wide > 5 && index % wide < wide - 5 && index > wide * 5 && index < wide * (deep - 5)).map((own) => own.at(-1)![1]);
    expect(Math.max(...inner) - Math.min(...inner)).toBeGreaterThan(0.001);
  });

  test('points its surface up and outwards', () => {
    const lowest = Math.min(...top!.normals.filter((_, index) => index % 3 === 1));
    expect(lowest).toBeGreaterThan(0);
  });

  test('is the same every time, and different for another name', () => {
    expect(makeRug(RUG, 'rug')).toEqual(makeRug(RUG, 'rug'));
    expect(makeRug(RUG, 'other')).not.toEqual(makeRug(RUG, 'rug'));
  });
});
