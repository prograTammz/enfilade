import * as THREE from 'three/webgpu';
import { attribute, int, ivec2, textureLoad, vertexIndex } from 'three/tsl';
import type { PlacedItem } from '../home-builder/items.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Tracer } from './bake.ts';
import { packTexels } from './light-file.ts';
import { liftOntoCurve } from './lift.ts';
import { findPlace, type FindPieces, type Piece } from './pieces.ts';

export interface ItemLightLayout {
  readonly starts: ReadonlyMap<string, readonly (number | undefined)[]>;
  readonly count: number;
}

export const LIGHT_START = 'lightStart';

const SMALL = 0.25;
const WIDE = 1024;
const TOWARDS_MIDDLE = 1 / 3;
const BURIED = 0.01;
const SAME_PLACE = 1e4;
const SAME_WAY = 8;
const ROUNDS = 4;
const REACH = 0.04;
const FOUR_ON_A_FACE = [0, 1, 2, 0] as const;
const LARGEST_STEP = 0.2;

const isLarge = ({ columns: { cell, wide, deep, top } }: PlacedItem): boolean => Math.max(wide * cell, deep * cell, top) >= SMALL;

export function layOutItemLight(placed: readonly PlacedItem[], piecesOf: FindPieces): ItemLightLayout {
  let count = 0;
  const starts = new Map(placed.filter(isLarge).map((one) => [one.item.id, piecesOf(one).map(({ geometry, part }) => {
    if (part?.isInside) return undefined;
    count += geometry.getAttribute('position').count;
    return count - geometry.getAttribute('position').count;
  })] as const));
  return { starts, count };
}

const takeThree = (values: Float32Array, corner: number): Vec3 => [values[corner * 3]!, values[corner * 3 + 1]!, values[corner * 3 + 2]!];

interface Corners {
  readonly places: Float32Array;
  readonly facings: Float32Array;
  readonly joints: Uint32Array;
}

function standCorners({ geometry, place }: Piece, one: PlacedItem, start: number, joints: Map<string, number>): Corners {
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const world = findPlace(one).multiply(place);
  const turn = new THREE.Matrix3().getNormalMatrix(world);
  const [at, facing] = [new THREE.Vector3(), new THREE.Vector3()];
  const [places, facings, own] = [new Float32Array(position.count * 3), new Float32Array(position.count * 3), new Uint32Array(position.count)];
  for (let corner = 0; corner < position.count; corner += 1) {
    at.fromBufferAttribute(position, corner).applyMatrix4(world).toArray(places, corner * 3);
    facing.fromBufferAttribute(normal, corner).applyNormalMatrix(turn).toArray(facings, corner * 3);
    const key = [at.x * SAME_PLACE, at.y * SAME_PLACE, at.z * SAME_PLACE, facing.x * SAME_WAY, facing.y * SAME_WAY, facing.z * SAME_WAY].map(Math.round).join();
    own[corner] = joints.get(key) ?? start + corner;
    joints.set(key, own[corner]!);
  }
  return { places, facings, joints: own };
}

export async function lightItems(tracer: Pick<Tracer, 'lightFours'>, placed: readonly PlacedItem[], piecesOf: FindPieces, { starts, count }: ItemLightLayout, rays: number): Promise<Uint32Array<ArrayBuffer>> {
  const [places, facings, shares, owners]: [number[], number[], number[], number[]] = [[], [], [], []];
  const jointOf = new Uint32Array(count);
  const [edges, lengths]: [number[], number[]] = [[], []];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const one of placed) {
    const joints = new Map<string, number>();
    piecesOf(one).forEach((piece, index) => {
      const start = starts.get(one.item.id)?.[index];
      if (start === undefined) return;
      const corners = standCorners(piece, one, start, joints);
      jointOf.set(corners.joints, start);
      const { array } = piece.geometry.getIndex()!;
      for (let first = 0; first < array.length; first += 3) {
        const three = [array[first]!, array[first + 1]!, array[first + 2]!] as const;
        const bent = three.map((corner) => ({ at: takeThree(corners.places, corner), facing: takeThree(corners.facings, corner) }));
        [a, b, c].forEach((point, step) => point.fromArray(corners.places, three[step]! * 3));
        const sides = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)] as const;
        const area = b.sub(a).cross(c.sub(a)).length();
        three.forEach((corner, step) => {
          edges.push(corners.joints[corner]!, corners.joints[three[(step + 1) % 3]!]!);
          lengths.push(sides[step]!);
        });
        const spots = three.map((_, step) => liftOntoCurve(bent, [0, 1, 2].map((other) => TOWARDS_MIDDLE / 3 + (other === step ? 1 - TOWARDS_MIDDLE : 0)) as unknown as Vec3));
        for (const side of piece.isTwoSided ? [1, -1] : [1]) {
          for (const step of FOUR_ON_A_FACE) {
            places.push(...spots[step]!);
            facings.push(...bent[step]!.facing.map((part) => part * side));
            shares.push(step === 0 ? area / 2 : area);
            owners.push(corners.joints[three[step]!]!);
          }
        }
      }
    });
  }
  if (count === 0) return new Uint32Array(0);
  const lights = await tracer.lightFours(Float32Array.from(places), Float32Array.from(facings), rays);
  const brightest = lights.reduce((sum, light) => sum + light, 0) / lights.length;
  const [sums, totals] = [new Float64Array(count * 3), new Float64Array(count)];
  owners.forEach((joint, sample) => {
    const own = [lights[sample * 3]!, lights[sample * 3 + 1]!, lights[sample * 3 + 2]!] as const;
    if (Math.max(...own) < brightest * BURIED) return;
    own.forEach((light, channel) => (sums[joint * 3 + channel]! += light * shares[sample]!));
    totals[joint]! += shares[sample]!;
  });
  spread(sums, totals, edges);
  const smooth = smoothAlong(Float64Array.from(sums, (sum, index) => (totals[Math.floor(index / 3)]! > 0 ? sum / totals[Math.floor(index / 3)]! : 0)), edges, lengths);
  const colours = new Float32Array(count * 3);
  for (let corner = 0; corner < count; corner += 1) {
    const joint = jointOf[corner]!;
    for (let channel = 0; channel < 3; channel += 1) colours[corner * 3 + channel] = smooth[joint * 3 + channel]!;
  }
  return packTexels(colours, 3);
}

function spread(sums: Float64Array, totals: Float64Array, edges: readonly number[]): void {
  for (let isDone = false; !isDone; ) {
    isDone = true;
    const reached = new Map<number, [number, number, number, number]>();
    for (let edge = 0; edge < edges.length; edge += 2) {
      for (const [from, to] of [[edges[edge]!, edges[edge + 1]!], [edges[edge + 1]!, edges[edge]!]] as const) {
        if (totals[from]! === 0 || totals[to]! > 0) continue;
        const sum = reached.get(to) ?? [0, 0, 0, 0];
        for (let channel = 0; channel < 3; channel += 1) sum[channel]! += sums[from * 3 + channel]! / totals[from]!;
        sum[3] += 1;
        reached.set(to, sum);
      }
    }
    for (const [joint, [red, green, blue, count]] of reached) {
      sums.set([red, green, blue], joint * 3);
      totals[joint] = count;
      isDone = false;
    }
  }
}

function smoothAlong(lights: Float64Array, edges: readonly number[], lengths: readonly number[]): Float64Array {
  let now = lights;
  const brightnessAt = (joint: number): number => now[joint * 3]! * 0.2126 + now[joint * 3 + 1]! * 0.7152 + now[joint * 3 + 2]! * 0.0722;
  const nearness = lengths.map((length) => Math.exp(-((length / REACH) ** 2)));
  for (let round = 0; round < ROUNDS; round += 1) {
    const [next, weights] = [Float64Array.from(now), new Float64Array(now.length / 3).fill(1)];
    nearness.forEach((near, edge) => {
      const [one, other] = [edges[edge * 2]!, edges[edge * 2 + 1]!];
      const [here, there] = [brightnessAt(one), brightnessAt(other)];
      const share = near * Math.exp(-(((there - here) / (Math.max((here + there) / 2, Number.MIN_VALUE) * LARGEST_STEP)) ** 2));
      for (const [to, from] of [[one, other], [other, one]] as const) {
        for (let channel = 0; channel < 3; channel += 1) next[to * 3 + channel]! += now[from * 3 + channel]! * share;
        weights[to]! += share;
      }
    });
    now = next.map((light, index) => light / weights[Math.floor(index / 3)]!);
  }
  return now;
}

export function createItemLights(layers: readonly Uint32Array[]): readonly THREE.Node<'vec3'>[] {
  const each = Math.max(...layers.map(({ length }) => Math.ceil(length / WIDE)), 1);
  const high = each * layers.length;
  const cells = new Uint32Array(WIDE * high);
  layers.forEach((texels, index) => cells.set(texels, index * each * WIDE));
  const map = new THREE.DataTexture(cells, WIDE, high, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  map.needsUpdate = true;
  const corner = int(attribute<'float'>(LIGHT_START, 'float').add(0.5)).add(int(vertexIndex));
  return layers.map((_, index) => textureLoad(map, ivec2(corner.mod(WIDE), corner.div(WIDE).add(index * each))).rgb as THREE.Node<'vec3'>);
}
