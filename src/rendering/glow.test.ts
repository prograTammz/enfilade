import { expect, test } from 'vitest';
import { makeFloorLamp } from '../asset-pipeline/furnishings.ts';
import { placeLamps, groupLamps, type PlacedLamp } from '../home-builder/lamps.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import { cross3, dot3, minus3, type Vec3 } from '../home-builder/surface.ts';
import type { Lamp } from '../scene-contract/home.ts';
import { aimBeam, findGlows, shineAt, type Glow } from './glow.ts';

const BULB: Lamp = { id: 'bulb', room: 'room', at: [2, 3], height: 1.5, lumens: 1000, kelvin: 3000 };
const LAMP = { id: 'lamp', room: 'room', at: [1, 2], turn: 90, make: { kind: 'floor-lamp', tall: 1.6, wide: 0.42, material: 'steel', shade: 'linen' } } as const;
const parts = makeFloorLamp(LAMP.make);
const holder = { item: LAMP, low: 0.02, way: [0, 1] } as unknown as PlacedItem;
const white = () => [1, 1, 1] as const;

const place = (lamp: Partial<Lamp>): PlacedLamp => placeLamps({ lamps: [{ ...BULB, ...lamp }] }, [holder], new Map([['lamp', parts]]))[0]!;
const trianglesOf = ({ triangles, light }: Glow) =>
  Array.from({ length: light.length / 3 }, (_, index) => {
    const [a, b, c] = [0, 1, 2].map((corner) => [...triangles.subarray(index * 9 + corner * 3, index * 9 + corner * 3 + 3)] as unknown as Vec3) as [Vec3, Vec3, Vec3];
    const across = cross3(minus3(b, a), minus3(c, a));
    return { middle: a.map((part, axis) => (part + b[axis]! + c[axis]!) / 3) as unknown as Vec3, across, area: Math.hypot(...across) / 2, light: light[index * 3]! };
  });
const lumensOf = (glow: Glow): number => trianglesOf(glow).reduce((sum, { area, light }) => sum + area * light * Math.PI, 0) * 1000;

test('a bare bulb gives all of its light, outwards on every side', () => {
  const { lamp: _, at, ...rest } = place({});
  expect(at).toEqual([2, 1.5, 3]);
  const [glow] = findGlows({ lamp: BULB, at, ...rest }, white);
  expect(lumensOf(glow!)).toBeCloseTo(1000, 1);
  for (const { middle, across } of trianglesOf(glow!)) expect(dot3(across, minus3(middle, at))).toBeGreaterThan(0);
});

test('a strip gives all of its light downwards, along the way it is turned', () => {
  const [glow] = findGlows(place({ length: 1.2, turn: 90 }), white);
  expect(lumensOf(glow!)).toBeCloseTo(1000, 1);
  for (const { across } of trianglesOf(glow!)) expect(across[1]).toBeLessThan(0);
  const depths = [...glow!.triangles].filter((_, index) => index % 3 === 2);
  expect(Math.max(...depths) - Math.min(...depths)).toBeCloseTo(1.2, 5);
});

test.each([15, 38, 60, 110, 120])('a spot of %i degrees is half as bright at the edge of its beam', (degrees) => {
  const { depth, share } = aimBeam(degrees);
  expect(shineAt(depth, (degrees * Math.PI) / 360) / shineAt(depth, 0)).toBeCloseTo(0.5, 3);
  const [glow] = findGlows(place({ beam: degrees }), white);
  expect(lumensOf(glow!) * share / Math.PI).toBeCloseTo(1000, 0);
  for (const { across } of trianglesOf(glow!)) expect(across[1]).toBeLessThan(0);
});

test('the bulb of a floor lamp sits inside its shade, and the shade glows outwards with less light than it gets', () => {
  const { room, at, height: _, ...own } = BULB;
  const lamp = placeLamps({ lamps: [{ ...own, item: 'lamp' }] }, [holder], new Map([['lamp', parts]]))[0]!;
  expect(lamp.radius).toBeCloseTo(0.03, 4);
  expect(lamp.at[0]).toBeCloseTo(1, 4);
  expect(lamp.at[2]).toBeCloseTo(2, 4);
  expect(lamp.at[1]).toBeGreaterThan(1.3);
  const [bulb, shade] = findGlows(lamp, white);
  expect(lumensOf(bulb!)).toBeCloseTo(1000, 1);
  expect(lumensOf(shade!)).toBeGreaterThan(150);
  expect(lumensOf(shade!)).toBeLessThan(400);
  for (const { middle, across } of trianglesOf(shade!)) expect(dot3(across, minus3(middle, lamp.at))).toBeGreaterThan(0);
});

test('lamps with the same switch, strength and colour are lit together', () => {
  const lamps = [{}, { id: 'second' }, { id: 'third', kelvin: 4000 }, { id: 'alone', switch: undefined }].map((change) => place({ switch: 'ceiling', ...change } as Partial<Lamp>));
  expect(groupLamps(lamps).map(({ id, lamps: all }) => [id, all.map(({ lamp }) => lamp.id)])).toEqual([['ceiling-0', ['bulb', 'second']], ['ceiling-1', ['third']], ['alone-0', ['alone']]]);
});
