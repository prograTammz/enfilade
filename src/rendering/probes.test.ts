import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf } from '../scene-contract/plan.ts';
import { FACINGS, fitWaves, layOutProbes, NOWHERE, wavesAt, type ProbeLayout } from './probes.ts';

const roomsOf = (name: string): readonly Room[] => JSON.parse(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8')).rooms;
const cellAt = ({ size, cells }: ProbeLayout, [x, y, z]: Vec3): number => cells[(z * size[1] + y) * size[0] + x]!;
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = ([x, y, z]: Vec3): Vec3 => [x, y, z].map((part) => part / Math.hypot(x, y, z)) as unknown as Vec3;

function lightFrom(numbers: readonly number[], facing: Vec3): Vec3 {
  const waves = wavesAt(facing);
  return [0, 1, 2].map((channel) => {
    const own = [...numbers.slice(channel * 4, channel * 4 + 4), ...numbers.slice(12 + channel * 4, 16 + channel * 4), numbers[24 + channel]!];
    return own.reduce((sum, part, wave) => sum + part * waves[wave]!, 0);
  }) as unknown as Vec3;
}

describe('light points in a room', () => {
  test('are at most 25 cm apart, and reach every wall, the floor and the ceiling', () => {
    const layout = layOutProbes(roomsOf('plain'));
    layout.rooms.forEach(({ low, last, perMetre }, index) => {
      const { outline, height } = roomsOf('plain')[index]!;
      const ends = [Math.max(...outline.map(([x]) => x)), height, Math.max(...outline.map(([, z]) => z))];
      for (const axis of [0, 1, 2] as const) {
        expect(1 / perMetre[axis]).toBeLessThanOrEqual(0.25 + 1e-9);
        expect(low[axis] + last[axis] / perMetre[axis]).toBeCloseTo(ends[axis]! - 0.08, 9);
      }
    });
  });

  test('stay inside slanted walls, and every cell outside borrows from the nearest one inside', () => {
    const rooms = roomsOf('slanted');
    const layout = layOutProbes(rooms);
    const clearance = ([x, , z]: Vec3, { outline }: Room): number => (isInside([x, z], outline) ? Math.min(...sidesOf(outline).map((side) => distanceToSide([x, z], side))) : -1);
    layout.rooms.forEach(({ low, last, perMetre, first }, index) => {
      let borrowed = 0;
      for (let z = 0; z <= last[2]; z += 1) {
        for (let y = 0; y <= last[1]; y += 1) {
          for (let x = 0; x <= last[0]; x += 1) {
            const here: Vec3 = [low[0] + x / perMetre[0], low[1] + y / perMetre[1], low[2] + z / perMetre[2]];
            const used = layout.places[cellAt(layout, [x, y, first + z])]!;
            expect(clearance(used, rooms[index]!)).toBeGreaterThan(0.0799);
            expect(used[1]).toBeCloseTo(here[1], 9);
            if (clearance(here, rooms[index]!) > 0.0801) expect(Math.hypot(used[0] - here[0], used[2] - here[2])).toBeLessThan(1e-9);
            else borrowed += 1;
          }
        }
      }
      expect(borrowed).toBeGreaterThan(0);
    });
  });

  test('of one room are never next to those of another', () => {
    const layout = layOutProbes(roomsOf('slanted'));
    const slices = layout.rooms.map(({ first, last }) => [first, first + last[2]] as const);
    expect(slices[1]![0]).toBe(slices[0]![1] + 1);
    expect(layout.size[2]).toBe(slices[1]![1] + 1);
    layout.rooms.forEach(({ last, first }, index) => {
      if (last[0] + 1 < layout.size[0]) expect(cellAt(layout, [last[0] + 1, 0, first]), String(index)).toBe(NOWHERE);
    });
  });

  test('exist in a room too thin for the usual distance from its walls', () => {
    const outline: readonly Point[] = [[0, 0], [8, 0], [8, 0.1], [0, 0.1]];
    const { places, cells } = layOutProbes([{ id: 'gap', outline, height: 2.5, floor: 'oak' }]);
    expect(places.length).toBeGreaterThan(0);
    expect([...cells].every((cell) => cell !== NOWHERE)).toBe(true);
  });

  test('move apart when a home has more rooms than a graphics chip can hold', () => {
    const rooms = Array.from({ length: 200 }, (_, index): Room => ({ id: `room-${index}`, outline: [[index * 6, 0], [index * 6 + 5, 0], [index * 6 + 5, 5], [index * 6, 5]], height: 2.6, floor: 'oak' }));
    const { size } = layOutProbes(rooms);
    expect(Math.max(size[0], size[1] * 7, size[2])).toBeLessThanOrEqual(2048);
  });
});

describe('nine numbers for each colour', () => {
  const facings = [...FACINGS, ...[[1, 0, 0], [0, 1, 0], [0, 0, -1], [0.3, -0.8, 0.5], [-0.6, 0.1, 0.7]].map((way) => unit(way as unknown as Vec3))];

  test('look in twenty directions that are spread evenly', () => {
    expect(FACINGS).toHaveLength(20);
    for (const facing of FACINGS) {
      expect(dot(facing, facing)).toBeCloseTo(1, 12);
      expect(FACINGS.filter((other) => dot(facing, other) > 0.74)).toHaveLength(4);
    }
  });

  test('give back light that is the same from everywhere', () => {
    const numbers = fitWaves(FACINGS.flatMap(() => [3, 2, 1]));
    expect(numbers).toHaveLength(28);
    for (const facing of facings) lightFrom(numbers, facing).forEach((light, channel) => expect(light).toBeCloseTo(3 - channel, 9));
  });

  test('give back exactly any light they can describe', () => {
    const wanted = [[2, 0.3, -0.7, 0.4, 0.2, -0.5, 0.6, 0.1, 0.3], [1, 0, 0.5, 0, 0, 0, 0, -0.2, 0], [3, 1, 1, 1, 0, 0, 0, 0, -0.4]];
    const lightOf = (facing: Vec3): readonly number[] => wanted.map((own) => own.reduce((sum, part, wave) => sum + part * wavesAt(facing)[wave]!, 0));
    const numbers = fitWaves(FACINGS.flatMap(lightOf));
    for (const facing of facings) lightFrom(numbers, facing).forEach((light, channel) => expect(light).toBeCloseTo(lightOf(facing)[channel]!, 9));
  });

  test('are brightest towards a single light, and nearly dark on the far side', () => {
    const from = unit([0.5, 0.6, -0.4]);
    const numbers = fitWaves(FACINGS.flatMap((facing) => [Math.max(dot(facing, from), 0), 0, 0]));
    for (const facing of facings) expect(Math.abs(lightFrom(numbers, facing)[0] - Math.max(dot(facing, from), 0))).toBeLessThan(0.1);
  });
});
