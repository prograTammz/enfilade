import type { MadePart } from '../asset-pipeline/made-shape.ts';
import type { Lamp } from '../scene-contract/home.ts';
import type { PlacedItem } from './items.ts';
import type { Vec3 } from './surface.ts';

export interface Shade {
  readonly material: string;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: readonly number[];
}

export interface PlacedLamp {
  readonly lamp: Lamp;
  readonly room: string;
  readonly at: Vec3;
  readonly radius: number;
  readonly shades: readonly Shade[];
}

const BULB = 0.03;

const turnBy = ([cos, sin]: PlacedItem['way'], x: number, z: number): readonly [number, number] => [cos * x - sin * z, sin * x + cos * z];

function standPart({ positions, normals, indices, material }: MadePart, { item: { at }, low, way }: PlacedItem): Shade {
  const [places, facings] = [new Float32Array(positions.length), new Float32Array(normals.length)];
  for (let first = 0; first < positions.length; first += 3) {
    const [x, z] = turnBy(way, positions[first]!, positions[first + 2]!);
    const [facingX, facingZ] = turnBy(way, normals[first]!, normals[first + 2]!);
    places.set([at[0] + x, low + positions[first + 1]!, at[1] + z], first);
    facings.set([facingX, normals[first + 1]!, facingZ], first);
  }
  return { material, positions: places, normals: facings, indices };
}

function measureBulb({ positions }: Shade): Pick<PlacedLamp, 'at' | 'radius'> {
  const ends = [0, 1, 2].map((axis) => {
    const all = positions.filter((_, index) => index % 3 === axis);
    return [Math.min(...all), Math.max(...all)] as const;
  });
  return { at: ends.map(([low, high]) => (low + high) / 2) as unknown as Vec3, radius: (ends[1]![1] - ends[1]![0]) / 2 };
}

export function placeLamps(lamps: readonly Lamp[], placed: readonly PlacedItem[], made: ReadonlyMap<string, readonly MadePart[]>): readonly PlacedLamp[] {
  return lamps.map((lamp): PlacedLamp => {
    if (lamp.item === undefined) return { lamp, room: lamp.room!, at: [lamp.at![0], lamp.height!, lamp.at![1]], radius: BULB, shades: [] };
    const holder = placed.find(({ item }) => item.id === lamp.item)!;
    const [{ item, low }, parts] = [holder, made.get(lamp.item) ?? []];
    const [bulb, shades] = [parts.find(({ glow }) => glow === 'bulb'), parts.filter(({ glow }) => glow === 'shade').map((part) => standPart(part, holder))];
    const place = bulb && lamp.height === undefined ? measureBulb(standPart(bulb, holder)) : { at: [item.at[0], low + lamp.height!, item.at[1]] as const, radius: BULB };
    return { lamp, room: item.room, ...place, shades };
  });
}
