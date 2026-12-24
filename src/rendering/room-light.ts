import * as THREE from 'three/webgpu';
import { Fn, If, int, texture, uniform, uv, vec3, vertexStage } from 'three/tsl';
import type { Building } from '../home-builder/build-home.ts';
import { findDaylight } from '../home-builder/daylight.ts';
import type { LightLayout } from '../home-builder/light-layout.ts';
import type { Room } from '../scene-contract/home.ts';
import { averageLight, brightnessOf, type Colour } from './eye.ts';
import { createLightMap, type LightPair, type SavedLight } from './light.ts';
import { createItemLight } from './item-light.ts';
import { createPlainLight } from './plain-light.ts';
import { createProbeLight } from './probe-light.ts';
import { layOutProbes } from './probes.ts';
import type { Switches } from './switches.ts';

type Light = THREE.Node<'vec3'>;

export interface RoomLight {
  averageIn(room: string): Colour | null;
  readonly outside: Light;
  onSurfaces(room: string): Light;
  onFurniture(room: string): Light;
  onLargeItems(room: string, isTwoSided: boolean): Light;
  numberOf(room: string): number;
  turnDoors(turns: readonly number[]): void;
}

export interface Share {
  readonly average: Colour;
  readonly share: number;
}

type Kind = 'onSurfaces' | 'onFurniture' | 'inCorners' | 'reliefOneSided' | 'reliefTwoSided';

const HARDLY = 0.002;
const UNSEEN = 0.00002;
const FAINT = 1e-5;
const LEAST_AND_MOST = [0.3, 2.5] as const;
const DARK: Colour = [0, 0, 0];

const sumOf = (colours: readonly Colour[]): Colour => colours.reduce(([r, g, b], [red, green, blue]) => [r + red, g + green, b + blue], DARK);

export function findMissing(parts: readonly Share[], even: Colour): Colour {
  const lost = sumOf(parts.map(({ average, share }) => scale(average, 1 - share)));
  return lost.map((part, channel) => (even[channel]! > 0 ? part / even[channel]! : 0)) as unknown as Colour;
}

const scale = ([red, green, blue]: Colour, by: number): Colour => [red * by, green * by, blue * by];

export type Scaled = readonly [average: Colour, share: Colour];

export const addLight = (parts: readonly Scaled[]): Colour => sumOf(parts.map(([average, share]): Colour => [average[0] * share[0], average[1] * share[1], average[2] * share[2]]));

function createPlainRoomLight(): RoomLight {
  const plain = createPlainLight();
  return { averageIn: () => null, outside: plain, onSurfaces: () => plain, onFurniture: () => plain, onLargeItems: () => plain, numberOf: () => 0, turnDoors: () => {} };
}

export function createRoomLight(rooms: readonly Room[], building: Building, layout: LightLayout, saved: SavedLight | null, { groups }: Switches): RoomLight {
  if (!saved) return createPlainRoomLight();
  const { sources, reachFrom } = findDaylight(rooms, building);
  const probeLayout = layOutProbes(rooms);
  const open = ({ surfaces, probes, items }: LightPair) => {
    const { onFurniture, reliefOneSided, reliefTwoSided } = createProbeLight(probeLayout, probes);
    const map = createLightMap(surfaces);
    return { onSurfaces: texture(map, uv(1)).level(int(0)).rgb as Light, onFurniture, inCorners: createItemLight(items), reliefOneSided, reliefTwoSided, averageIn: (room: string): Colour => averageLight(room, building.surfaces, layout, surfaces) };
  };
  const daylight = saved.daylight.map((pair, index) => ({ layer: open(pair), from: sources[index] ?? [], strength: null }));
  const lamps = saved.lamps.map((pair, index) => ({ layer: open(pair), from: [...reachFrom(groups[index]!.rooms, [])].filter(([, share]) => share > 0).map(([room]) => room), strength: groups[index]!.strength }));
  const even = saved.even && open(saved.even);

  const lit = new Map(rooms.map(({ id }) => {
    const all = [...daylight, ...lamps].map(({ layer, from, strength }) => ({ layer, from, strength, average: layer.averageIn(id), reach: uniform(from.includes(id) ? 1 : 0) }));
    const [byDay, byLamp] = [all.filter(({ strength }) => !strength), all.filter(({ strength }) => strength)];
    const most = brightnessOf(sumOf(byDay.map(({ average }) => average)));
    const parts = [...byDay.filter(({ average }) => brightnessOf(average) > most * HARDLY), ...byLamp.filter(({ average }) => brightnessOf(average) > UNSEEN)];
    return [id, { evenAverage: even?.averageIn(id) ?? DARK, parts, missing: uniform(new THREE.Vector3()) }] as const;
  }));

  const turnDoors: RoomLight['turnDoors'] = (turns) => {
    const reached = new Map([...daylight, ...lamps].map(({ from }) => [from, reachFrom(from, turns)]));
    for (const [id, { evenAverage, parts, missing }] of lit) {
      for (const { from, reach } of parts) reach.value = reached.get(from)!.get(id) ?? 0;
      const byDay = parts.filter(({ strength }) => !strength);
      missing.value.set(...findMissing(byDay.map(({ average, reach }) => ({ average, share: reach.value })), evenAverage));
    }
  };
  turnDoors([]);

  const addIn = (room: string, kind: Kind): Light => {
    const { parts, missing } = lit.get(room)!;
    const isSteady = ({ from, strength }: (typeof parts)[number]): boolean => !strength && from.includes(room);
    const steady = parts.filter(isSteady).map(({ layer }) => layer[kind]);
    const changing = parts.filter((part) => !isSteady(part));
    if (changing.length === 0 && (!even || steady.length > 0)) return steady.length > 0 ? steady.reduce((sum, light) => sum.add(light)) : vec3(0);
    return Fn(() => {
      const sum = vec3(0).toVar();
      for (const light of steady) sum.addAssign(light);
      for (const { layer, reach, strength } of changing) {
        const share = strength ? strength.mul(reach) : vec3(reach);
        If(share.y.greaterThan(0), () => void sum.addAssign(layer[kind].mul(share)));
      }
      if (even) If(missing.y.greaterThan(0), () => void sum.addAssign(even[kind].mul(missing)));
      return sum;
    })();
  };
  const addInRooms = (kind: Kind): ReadonlyMap<string, Light> => new Map(rooms.map(({ id }) => [id, addIn(id, kind)]));
  const [surfaces, furniture] = [addInRooms('onSurfaces'), addInRooms('onFurniture')];
  const lightLargeItems = (room: string, isTwoSided: boolean): Light => {
    const relief = addIn(room, isTwoSided ? 'reliefTwoSided' : 'reliefOneSided').toVar();
    return vertexStage(addIn(room, 'inCorners')).mul(relief.x.div(relief.y.max(FAINT)).clamp(...LEAST_AND_MOST));
  };
  return {
    averageIn: (room) => {
      const { parts, evenAverage, missing } = lit.get(room)!;
      return addLight([...parts.map(({ average, reach, strength }): Scaled => [average, strength ? scale(strength.value.toArray(), reach.value) : [reach.value, reach.value, reach.value]]), [evenAverage, missing.value.toArray()]]);
    },
    outside: daylight[0]?.layer.onSurfaces ?? vec3(0),
    onSurfaces: (room) => surfaces.get(room)!,
    onFurniture: (room) => furniture.get(room)!,
    onLargeItems: lightLargeItems,
    numberOf: (room) => rooms.findIndex(({ id }) => id === room),
    turnDoors,
  };
}
