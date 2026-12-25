import * as THREE from 'three/webgpu';
import { attribute, dot, float, int, luminance, normalWorld, normalWorldGeometry, positionWorld, texture3D, uniformArray, vec3, vec4 } from 'three/tsl';
import type { Tracer } from './bake.ts';
import { FACINGS, fitWaves, NOWHERE, SLOTS, type ProbeLayout } from './probes.ts';

export interface ProbeLight {
  readonly onFurniture: THREE.Node<'vec3'>;
  readonly reliefOneSided: THREE.Node<'vec3'>;
  readonly reliefTwoSided: THREE.Node<'vec3'>;
  lightAt(room: THREE.Node<'int'>, place: THREE.Node<'vec3'>, facing: THREE.Node<'vec3'>): THREE.Node<'vec3'>;
  reliefIn(room: string): THREE.Node<'vec3'>;
  numberOf(room: string): number;
}

export const ROOM_NUMBER = 'roomNumber';

const CHANNELS = 4;
const NUMBERS_PER_ROOM = 3;
const BRIGHTNESS = [0.2126, 0.7152, 0.0722];

export function packProbes({ size: [wide, tall, deep], places, cells }: ProbeLayout, lights: Float32Array): Uint32Array<ArrayBuffer> {
  const each = FACINGS.length * 3;
  const halves = places.map((_, place) => Uint16Array.from(fitWaves(lights.subarray(place * each, (place + 1) * each)), (part) => THREE.DataUtils.toHalfFloat(part)));
  const packed = new Uint16Array(wide * tall * SLOTS * deep * CHANNELS);
  cells.forEach((cell, index) => {
    if (cell === NOWHERE) return;
    const [x, y, z] = [index % wide, Math.floor(index / wide) % tall, Math.floor(index / (wide * tall))];
    for (let slot = 0; slot < SLOTS; slot += 1) packed.set(halves[cell]!.subarray(slot * CHANNELS, (slot + 1) * CHANNELS), (((z * SLOTS + slot) * tall + y) * wide + x) * CHANNELS);
  });
  return new Uint32Array(packed.buffer);
}

export async function bakeProbes(tracer: Tracer, layout: ProbeLayout, rays: number): Promise<Uint32Array<ArrayBuffer>> {
  const places = new Float32Array(layout.places.flatMap((place) => FACINGS.flatMap(() => place)));
  const facings = new Float32Array(layout.places.flatMap(() => FACINGS.flat()));
  return packProbes(layout, await tracer.lightPoints(places, facings, rays));
}

function createVolume(numbers: Uint16Array<ArrayBuffer>, [wide, tall, deep]: readonly [number, number, number]): THREE.Data3DTexture {
  const map = new THREE.Data3DTexture(numbers, wide, tall, deep);
  map.type = THREE.HalfFloatType;
  [map.minFilter, map.magFilter] = [THREE.LinearFilter, THREE.LinearFilter];
  map.needsUpdate = true;
  return map;
}

export function sumBroadLight(packed: Uint16Array, [wide, tall, deep]: readonly [number, number, number]): Uint16Array<ArrayBuffer> {
  const plane = wide * tall * CHANNELS;
  return Uint16Array.from({ length: plane * deep }, (_, index) => {
    const from = Math.floor(index / plane) * plane * SLOTS + (index % plane);
    return THREE.DataUtils.toHalfFloat(BRIGHTNESS.reduce((sum, weight, slot) => sum + weight * THREE.DataUtils.fromHalfFloat(packed[from + slot * plane]!), 0));
  });
}

function stackVolumes(layers: readonly Uint16Array[], [wide, tall, deep]: readonly [number, number, number]): Uint16Array<ArrayBuffer> {
  const plane = wide * tall * CHANNELS;
  const stacked = new Uint16Array(plane * layers.length * deep);
  layers.forEach((layer, index) => {
    for (let z = 0; z < deep; z += 1) stacked.set(layer.subarray(z * plane, (z + 1) * plane), (z * layers.length + index) * plane);
  });
  return stacked;
}

export function createProbeLights({ size: [wide, tall, deep], rooms }: ProbeLayout, layers: readonly Uint32Array[]): readonly ProbeLight[] {
  const packed = layers.map((texels) => new Uint16Array(texels.buffer, texels.byteOffset, texels.length * 2));
  const [high, broadHigh] = [tall * SLOTS * layers.length, tall * layers.length];
  const map = createVolume(stackVolumes(packed, [wide, tall * SLOTS, deep]), [wide, high, deep]);
  const broadMap = createVolume(stackVolumes(packed.map((layer) => sumBroadLight(layer, [wide, tall, deep])), [wide, tall, deep]), [wide, broadHigh, deep]);
  const numbers = uniformArray(rooms.flatMap(({ low, perMetre, last, first }) => [new THREE.Vector4(...low, first), new THREE.Vector4(...perMetre, 0), new THREE.Vector4(...last, 0)]), 'vec4');
  const findCell = (room: THREE.Node<'int'>, place: THREE.Node<'vec3'>) => {
    const row = (index: number) => vec4(numbers.element(room.mul(NUMBERS_PER_ROOM).add(index)) as unknown as THREE.Node<'vec4'>);
    const [from, perMetre, last] = [row(0), row(1), row(2)];
    return place.sub(from.xyz).mul(perMetre.xyz).clamp(vec3(0), last.xyz).add(vec3(0.5, 0.5, from.w.add(0.5))).toVar();
  };
  const open = (layer: number): ProbeLight => {
    const lookUp = (room: THREE.Node<'int'>, place: THREE.Node<'vec3'>) => {
      const cell = findCell(room, place);
      const slots = Array.from({ length: SLOTS }, (_, slot) => vec4(texture3D(map, cell.add(vec3(0, (layer * SLOTS + slot) * tall, 0)).div(vec3(wide, high, deep))).level(int(0))));
      return (facing: THREE.Node<'vec3'>): THREE.Node<'vec3'> => {
        const { x, y, z } = facing;
        const [broad, fine] = [vec4(float(1), x, y, z), vec4(x.mul(y), y.mul(z), x.mul(z), x.mul(x).sub(z.mul(z)))];
        const parts = (wave: THREE.Node<'vec4'>, from: number) => vec3(dot(slots[from]!, wave), dot(slots[from + 1]!, wave), dot(slots[from + 2]!, wave));
        return parts(broad, 0).add(parts(fine, 3)).add(slots[6]!.xyz.mul(y.mul(y).mul(3).sub(1))).max(0);
      };
    };
    const here = lookUp(int(attribute<'float'>(ROOM_NUMBER, 'float').add(0.5)), positionWorld);
    const [shown, flat] = [normalWorld, normalWorldGeometry].map((facing) => luminance(here(facing))) as [THREE.Node<'float'>, THREE.Node<'float'>];
    const numberOf = (room: string): number => rooms.findIndex(({ id }) => id === room);
    return {
      onFurniture: here(normalWorld),
      reliefOneSided: vec3(shown, flat, 0),
      reliefTwoSided: vec3(shown, flat.add(luminance(here(normalWorldGeometry.negate()))).mul(0.5), 0),
      lightAt: (room, place, facing) => lookUp(room, place)(facing),
      reliefIn(room) {
        const waves = vec4(texture3D(broadMap, findCell(int(numberOf(room)), positionWorld).add(vec3(0, layer * tall, 0)).div(vec3(wide, broadHigh, deep))).level(int(0))).toVar();
        const facing = (way: THREE.Node<'vec3'>): THREE.Node<'float'> => dot(waves, vec4(float(1), way));
        return vec3(facing(normalWorld), facing(normalWorldGeometry), waves.x);
      },
      numberOf,
    };
  };
  return layers.map((_, index) => open(index));
}
