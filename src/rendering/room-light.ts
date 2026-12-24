import * as THREE from 'three/webgpu';
import { Fn, If, int, texture, uniform, uv, vec3 } from 'three/tsl';
import type { Building } from '../home-builder/build-home.ts';
import { findDaylight } from '../home-builder/daylight.ts';
import type { LightLayout } from '../home-builder/light-layout.ts';
import type { Room } from '../scene-contract/home.ts';
import { averageLight, brightnessOf, type Colour } from './eye.ts';
import { createLightMap, type LightPair, type SavedLight } from './light.ts';
import { createPlainLight } from './plain-light.ts';
import { createProbeLight } from './probe-light.ts';
import { layOutProbes } from './probes.ts';

type Light = THREE.Node<'vec3'>;

export interface RoomLight {
  readonly average: ReadonlyMap<string, Colour>;
  readonly outside: Light;
  onSurfaces(room: string): Light;
  onFurniture(room: string): Light;
  numberOf(room: string): number;
  turnDoors(turns: readonly number[]): void;
}

export interface Share {
  readonly average: Colour;
  readonly share: number;
}

const HARDLY = 0.002;
const DARK: Colour = [0, 0, 0];

const sumOf = (colours: readonly Colour[]): Colour => colours.reduce(([r, g, b], [red, green, blue]) => [r + red, g + green, b + blue], DARK);

export function findMissing(parts: readonly Share[], even: Colour): Colour {
  const lost = sumOf(parts.map(({ average: [red, green, blue], share }): Colour => [red * (1 - share), green * (1 - share), blue * (1 - share)]));
  return lost.map((part, channel) => (even[channel]! > 0 ? part / even[channel]! : 0)) as unknown as Colour;
}

function createPlainRoomLight(): RoomLight {
  const plain = createPlainLight();
  return { average: new Map(), outside: plain, onSurfaces: () => plain, onFurniture: () => plain, numberOf: () => 0, turnDoors: () => {} };
}

export function createRoomLight(rooms: readonly Room[], building: Building, layout: LightLayout, saved: SavedLight | null): RoomLight {
  if (!saved) return createPlainRoomLight();
  const { sources, reachFrom } = findDaylight(rooms, building);
  const probeLayout = layOutProbes(rooms);
  const open = ({ surfaces, probes }: LightPair) => {
    const { onFurniture, numberOf } = createProbeLight(probeLayout, probes);
    const map = createLightMap(surfaces);
    return { onSurfaces: texture(map, uv(1)).level(int(0)).rgb as Light, onFurniture, numberOf, averageIn: (room: string): Colour => averageLight(room, building.surfaces, layout, surfaces) };
  };
  const [daylight, even] = [saved.daylight.map(open), saved.even && open(saved.even)];

  const lit = new Map(rooms.map(({ id }) => {
    const all = sources.map((source, index) => ({ layer: daylight[index]!, source, average: daylight[index]!.averageIn(id), share: uniform(source.includes(id) ? 1 : 0) }));
    const average = sumOf(all.map((part) => part.average));
    const parts = all.filter((part) => brightnessOf(part.average) > brightnessOf(average) * HARDLY);
    return [id, { average, evenAverage: even?.averageIn(id) ?? DARK, parts, missing: uniform(new THREE.Vector3()) }] as const;
  }));

  const turnDoors: RoomLight['turnDoors'] = (turns) => {
    const reached = new Map(sources.map((source) => [source, reachFrom(source, turns)]));
    for (const [id, { evenAverage, parts, missing }] of lit) {
      for (const { source, share } of parts) share.value = reached.get(source)!.get(id) ?? 0;
      missing.value.set(...findMissing(parts.map((part) => ({ average: part.average, share: part.share.value })), evenAverage));
    }
  };
  turnDoors([]);

  const addIn = (room: string, kind: 'onSurfaces' | 'onFurniture'): Light => {
    const { parts, missing } = lit.get(room)!;
    if (!even || parts.every(({ source }) => source.includes(room))) return parts.length > 0 ? parts.map(({ layer }) => layer[kind]).reduce((sum, light) => sum.add(light)) : vec3(0);
    return Fn(() => {
      const sum = vec3(0).toVar();
      for (const { layer, share } of parts) If(share.greaterThan(0), () => void sum.addAssign(layer[kind].mul(share)));
      If(missing.y.greaterThan(0), () => void sum.addAssign(even[kind].mul(missing)));
      return sum;
    })();
  };
  const add = (kind: 'onSurfaces' | 'onFurniture'): ReadonlyMap<string, Light> => new Map(rooms.map(({ id }) => [id, addIn(id, kind)]));
  const [surfaces, furniture] = [add('onSurfaces'), add('onFurniture')];
  return {
    average: new Map([...lit].map(([id, { average }]) => [id, average])),
    outside: daylight[0]!.onSurfaces,
    onSurfaces: (room) => surfaces.get(room)!,
    onFurniture: (room) => furniture.get(room)!,
    numberOf: daylight[0]!.numberOf,
    turnDoors,
  };
}
