import type { MadePart } from '../asset-pipeline/made-shape.ts';
import type { Home, Lamp } from '../scene-contract/home.ts';
import { switchOf } from '../scene-contract/lamps.ts';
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

export interface LampGroup {
  readonly id: string;
  readonly switch: string;
  readonly lumens: number;
  readonly kelvin: number;
  readonly lamps: readonly PlacedLamp[];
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

export function placeLamps({ lamps }: Pick<Home, 'lamps'>, placed: readonly PlacedItem[], made: ReadonlyMap<string, readonly MadePart[]>): readonly PlacedLamp[] {
  return lamps.map((lamp): PlacedLamp => {
    if (lamp.item === undefined) return { lamp, room: lamp.room!, at: [lamp.at![0], lamp.height!, lamp.at![1]], radius: BULB, shades: [] };
    const holder = placed.find(({ item }) => item.id === lamp.item)!;
    const [{ item, low }, parts] = [holder, made.get(lamp.item) ?? []];
    const [bulb, shades] = [parts.find(({ glow }) => glow === 'bulb'), parts.filter(({ glow }) => glow === 'shade').map((part) => standPart(part, holder))];
    const place = bulb && lamp.height === undefined ? measureBulb(standPart(bulb, holder)) : { at: [item.at[0], low + lamp.height!, item.at[1]] as const, radius: BULB };
    return { lamp, room: item.room, ...place, shades };
  });
}

export function groupLamps(lamps: readonly PlacedLamp[]): readonly LampGroup[] {
  const alike = Map.groupBy(lamps, ({ lamp }) => [switchOf(lamp), lamp.lumens, lamp.kelvin].join('\n'));
  const parts = new Map<string, number>();
  return [...alike.values()].map((group) => {
    const { lumens, kelvin } = group[0]!.lamp;
    const name = switchOf(group[0]!.lamp);
    const part = parts.get(name) ?? 0;
    parts.set(name, part + 1);
    return { id: `${name}-${part}`, switch: name, lumens, kelvin, lamps: group };
  });
}
