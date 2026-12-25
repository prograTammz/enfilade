import * as THREE from 'three/webgpu';
import { Fn, If, luminance, uniform, vec3, vertexStage } from 'three/tsl';
import type { Building } from '../home-builder/build-home.ts';
import { findDaylight, openShare } from '../home-builder/daylight.ts';
import type { LightLayout } from '../home-builder/light-layout.ts';
import { findDaySources, findShut } from '../home-builder/windows.ts';
import { PLASTER, type Home } from '../scene-contract/home.ts';
import { brightnessOf, type Colour, type Look } from './eye.ts';
import { createLightMaps, type LightPair, type SavedLight } from './light.ts';
import { averageGlow, findGaps, lightThroughGap } from './gap-light.ts';
import { knowColours } from './glow-meshes.ts';
import { createItemLights } from './item-light.ts';
import { createPlainLight } from './plain-light.ts';
import { createProbeLights } from './probe-light.ts';
import { layOutProbes } from './probes.ts';
import { averageLight, listSights } from './sights.ts';
import type { Switches } from './switches.ts';
import type { Hour } from './times.ts';

type Light = THREE.Node<'vec3'>;

export type Seen = 'one-sided' | 'two-sided' | 'through';

export interface RoomLight {
  lookIn(room: string): Look | null;
  readonly outside: Light;
  onSurfaces(room: string, hasRelief: boolean): Light;
  onFurniture(room: string): Light;
  onLargeItems(room: string, seen: Seen): Light;
  numberOf(room: string): number;
  turnDoors(turns: readonly number[]): void;
  pullCurtains(shareOf: (curtain: string) => number): void;
  followTime(): void;
}

export interface Share {
  readonly average: Colour;
  readonly share: number;
}


const HARDLY = 0.002;
const UNSEEN = 0.00002;
const FAINT = 1e-5;
const LEAST_FROM_FRONT = 0.6;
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
  return { lookIn: () => null, outside: plain, onSurfaces: () => plain, onFurniture: () => plain, onLargeItems: () => plain, numberOf: () => 0, turnDoors: () => {}, pullCurtains: () => {}, followTime: () => {} };
}

export function createRoomLight({ rooms, items, materials }: Pick<Home, 'rooms' | 'items' | 'materials'>, building: Building, layout: LightLayout, saved: SavedLight | null, { groups }: Switches, hours: readonly Hour[]): RoomLight {
  if (!saved) return createPlainRoomLight();
  const { reachFrom } = findDaylight(rooms, building);
  const sources = findDaySources(rooms, items, building);
  const covered = sources.filter(({ covers }) => covers.length > 0).map((source) => ({ source, lets: source.covers.reduce((sum, { lets }) => sum + lets, 0) / source.covers.length, drawn: 0 }));
  const probeLayout = layOutProbes(rooms);
  const sights = new Map(rooms.map(({ id }) => [id, listSights(id, building, layout)] as const));
  const pairs = [...[...saved.byTime.values()].flatMap(({ daylight, shut }) => [...daylight, ...shut]), ...saved.lamps, ...(saved.even ? [saved.even] : [])];
  const [surfaceLights, probeLights, itemLights] = [createLightMaps(pairs.map(({ surfaces }) => surfaces)), createProbeLights(probeLayout, pairs.map(({ probes }) => probes)), createItemLights(pairs.map(({ items }) => items))];
  const open = (pair: LightPair) => {
    const index = pairs.indexOf(pair);
    const { surfaces } = pair;
    const { onFurniture, reliefOneSided, reliefTwoSided, reliefIn } = probeLights[index]!;
    return { onSurfaces: surfaceLights[index]!, onFurniture, inCorners: itemLights[index]!, reliefOneSided, reliefTwoSided, reliefIn, lightsIn: (room: string): readonly Colour[] => sights.get(room)!.lightFrom(surfaces) };
  };
  const windows = hours.flatMap((hour) => {
    const { daylight = [], shut = [] } = saved.byTime.get(hour.time.id) ?? {};
    const byTime = hours.length > 1 ? uniform(new THREE.Vector3()) : null;
    const strengthOf = (curtain: (typeof covered)[number] | undefined) => (curtain || byTime ? uniform(new THREE.Vector3()) : null);
    return [
      ...daylight.map((pair, index) => {
        const curtain = covered.find(({ source }) => source === sources[index]);
        return { kind: 'day', layer: open(pair), from: sources[index]?.rooms ?? [], strength: strengthOf(curtain), hour, byTime, curtain } as const;
      }),
      ...shut.map((pair, index) => ({ kind: 'shut', layer: open(pair), from: covered[index]!.source.rooms, strength: strengthOf(covered[index]), hour, byTime, curtain: covered[index] }) as const),
    ];
  });
  const lamps = saved.lamps.map((pair, index) => ({ layer: open(pair), from: [...reachFrom(groups[index]!.rooms, [])].filter(([, share]) => share > 0).map(([room]) => room), strength: groups[index]!.strength, hour: null, byTime: null, kind: 'lamp' }) as const);
  const layers = [...windows, ...lamps];
  const even = saved.even && open(saved.even);

  const lit = new Map(rooms.map(({ id }) => {
    const seen = sights.get(id)!.all;
    const all = layers.map(({ kind, layer, from, strength, hour, byTime }) => {
      const lights = layer.lightsIn(id);
      return { kind, layer, from, strength, hour, byTime, lights, average: averageLight(seen, lights), reach: uniform(from.includes(id) ? 1 : 0) };
    });
    const evenLights = even?.lightsIn(id) ?? seen.map(() => DARK);
    const [byDay, others] = [all.filter(({ kind }) => kind === 'day'), all.filter(({ kind }) => kind !== 'day')];
    const mostAt = (wanted: Hour | null): number => brightnessOf(sumOf(byDay.filter(({ hour }) => hour === wanted).map(({ average }) => average)));
    const parts = [...byDay.filter(({ average, hour }) => brightnessOf(average) > mostAt(hour) * HARDLY), ...others.filter(({ average }) => brightnessOf(average) > UNSEEN)];
    return [id, { evenLights, evenAverage: averageLight(seen, evenLights), parts, missing: uniform(new THREE.Vector3()) }] as const;
  }));

  const colourOf = knowColours({ materials });
  const gaps = findGaps(building.swings).map((gap) => ({ gap, closed: { value: 1 }, colour: colourOf(rooms.find(({ id }) => id === gap.from)!.walls ?? PLASTER) }));
  const fromGap = ({ gap, closed, colour }: (typeof gaps)[number]): Colour => averageIn(gap.from).map((part, channel) => part * colour[channel]! * closed.value) as unknown as Colour;
  const averageIn = (room: string): Colour => {
    const { parts, evenAverage, missing } = lit.get(room)!;
    return addLight([...parts.map(({ average, strength, reach }): Scaled => [average, strength ? scale(strength.value.toArray(), reach.value) : [reach.value, reach.value, reach.value]]), [evenAverage, missing.value.toArray()]]);
  };

  const fillMissing = (): void => {
    for (const { evenAverage, parts, missing } of lit.values()) {
      const byDay = parts.flatMap(({ average, reach, hour }) => (hour ? [{ average: scale(average, hour.share), share: reach.value }] : []));
      missing.value.set(...findMissing(byDay, evenAverage));
    }
  };
  const turnDoors: RoomLight['turnDoors'] = (turns) => {
    for (const { gap, closed } of gaps) closed.value = 1 - openShare(turns[gap.door] ?? 0);
    const reached = new Map(layers.map(({ from }) => [from, reachFrom(from, turns)]));
    for (const [id, { parts }] of lit) for (const { from, reach } of parts) reach.value = reached.get(from)!.get(id) ?? 0;
    fillMissing();
  };
  turnDoors([]);

  const lightWindows = (): void => {
    for (const { kind, strength, hour, byTime, curtain } of windows) {
      const { drawn, lets } = curtain ?? { drawn: 0, lets: 0 };
      byTime?.value.setScalar(hour.share);
      strength?.value.setScalar(hour.share * (kind === 'day' ? 1 - drawn : drawn * lets));
    }
  };
  lightWindows();

  const pullCurtains: RoomLight['pullCurtains'] = (shareOf) => {
    for (const curtain of covered) curtain.drawn = findShut(curtain.source, shareOf);
    lightWindows();
  };

  type Layer = ReturnType<typeof open>;
  type Part = NonNullable<ReturnType<typeof lit.get>>['parts'][number];
  const addIn = (room: string, pick: (layer: Layer) => Light, isRelief = false, parts: readonly Part[] = lit.get(room)!.parts): Light => {
    const { missing } = lit.get(room)!;
    const isSteady = ({ from, strength }: (typeof parts)[number]): boolean => !strength && from.includes(room);
    const steady = parts.filter(isSteady).map(({ layer }) => pick(layer));
    const changing = parts.filter((part) => !isSteady(part));
    if (changing.length === 0 && (!even || steady.length > 0)) return steady.length > 0 ? steady.reduce((sum, light) => sum.add(light)) : vec3(0);
    return Fn(() => {
      const sum = vec3(0).toVar();
      for (const light of steady) sum.addAssign(light);
      for (const { layer, reach, strength } of changing) {
        const share = strength ? (isRelief ? vec3(luminance(strength)) : strength).mul(reach) : vec3(reach);
        If(share.y.greaterThan(0), () => void sum.addAssign(pick(layer).mul(share)));
      }
      if (even) If(missing.y.greaterThan(0), () => void sum.addAssign(pick(even).mul(isRelief ? vec3(luminance(missing)) : missing)));
      return sum;
    })();
  };
  const addInRooms = (pick: (layer: Layer) => Light): ReadonlyMap<string, Light> => new Map(rooms.map(({ id }) => [id, addIn(id, pick)]));
  const throughGaps = (room: string): Light | null => {
    const lights = gaps.filter(({ gap }) => gap.room === room).map((one) => {
      const light = uniform(new THREE.Vector3()).onRenderUpdate((_, self) => void self.value.fromArray(fromGap(one)));
      return lightThroughGap(one.gap, light);
    });
    return lights.length > 0 ? lights.reduce((sum, light) => sum.add(light)) : null;
  };
  const addGaps = (room: string, light: Light): Light => {
    const extra = throughGaps(room);
    return extra ? light.add(extra) : light;
  };
  const onFlats = addInRooms(({ onSurfaces }) => onSurfaces);
  const surfaces = new Map([...onFlats].map(([room, light]) => [room, addGaps(room, light)]));
  const furniture = addInRooms(({ onFurniture }) => onFurniture);
  const compareFacings = (relief: Light): THREE.Node<'float'> => relief.x.div(relief.y.max(FAINT)).clamp(...LEAST_AND_MOST);
  const compareBumps = (relief: Light): THREE.Node<'float'> => relief.x.sub(relief.y).div(relief.y.max(relief.z.mul(LEAST_FROM_FRONT)).max(FAINT)).add(1).clamp(...LEAST_AND_MOST);
  const lightLargeItems = (room: string, seen: Seen): Light => {
    if (seen === 'through') return vertexStage(addIn(room, (layer) => layer.inCorners, false, lit.get(room)!.parts.filter(({ kind }) => kind !== 'shut').map((part) => (part.kind === 'day' ? { ...part, strength: part.byTime } : part))));
    const inCorners = vertexStage(addIn(room, (layer) => layer.inCorners));
    const relief = addIn(room, ({ reliefTwoSided, reliefOneSided }) => (seen === 'two-sided' ? reliefTwoSided : reliefOneSided), true).toVar();
    return inCorners.mul(compareFacings(relief));
  };
  const outside = hours.flatMap((wanted) => windows.filter(({ hour }) => hour === wanted).slice(0, 1).map(({ layer, byTime }) => (byTime ? layer.onSurfaces.mul(byTime) : layer.onSurfaces)));
  return {
    lookIn: (room) => {
      const { parts, evenAverage, evenLights, missing } = lit.get(room)!;
      const shares = parts.map(({ reach, strength }): Colour => (strength ? scale(strength.value.toArray(), reach.value) : [reach.value, reach.value, reach.value]));
      const even = missing.value.toArray();
      const add = (ofPart: (part: (typeof parts)[number]) => Colour, ofEven: Colour): Colour => addLight([...parts.map((part, index): Scaled => [ofPart(part), shares[index]!]), [ofEven, even]]);
      const own = add(({ average }) => average, evenAverage);
      const average = sumOf([own, ...gaps.filter(({ gap }) => gap.room === room).map((one) => scale(fromGap(one), averageGlow(one.gap)))]);
      return { average, sights: sights.get(room)!.all, lights: evenLights.map((own, index) => add(({ lights }) => lights[index]!, own)) };
    },
    outside: outside.length > 0 ? outside.reduce((sum, light) => sum.add(light)) : vec3(0),
    onSurfaces: (room, hasRelief) => (hasRelief ? surfaces.get(room)!.mul(compareBumps(addIn(room, ({ reliefIn }) => reliefIn(room), true).toVar())) : surfaces.get(room)!),
    onFurniture: (room) => furniture.get(room)!,
    onLargeItems: lightLargeItems,
    numberOf: (room) => rooms.findIndex(({ id }) => id === room),
    turnDoors,
    pullCurtains,
    followTime() {
      lightWindows();
      fillMissing();
    },
  };
}
