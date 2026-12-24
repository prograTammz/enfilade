export type Corner = readonly [x: number, y: number, z: number, normalX: number, normalY: number, normalZ: number, u: number, v: number];
export type Triangle = readonly [Corner, Corner, Corner];

export interface LightShape {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colours: Float32Array;
  readonly isTwoSided: boolean;
}

export interface PatchLayout {
  readonly patches: readonly Uint32Array[];
  readonly speakers: readonly Uint8Array[];
  readonly count: number;
}

export const PATCH_CELL = 3;

const PATCH = 0.12;
const GROWTH = 1.25;
const SPEAKERS = 2;

const apart = (a: Corner, b: Corner): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const between = (a: Corner, b: Corner): Corner => a.map((part, index) => (part + b[index]!) / 2) as unknown as Corner;

export function splitTriangle(triangle: Triangle, longest: number): readonly Triangle[] {
  const done: Triangle[] = [];
  const waiting: Triangle[] = [triangle];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const [a, b, c] = next;
    const [ab, bc, ca] = [apart(a, b), apart(b, c), apart(c, a)];
    const most = Math.max(ab, bc, ca);
    if (most <= longest) done.push(next);
    else if (most === ab) waiting.push([a, between(a, b), c], [between(a, b), b, c]);
    else if (most === bc) waiting.push([a, b, between(b, c)], [a, between(b, c), c]);
    else waiting.push([a, b, between(c, a)], [between(c, a), b, c]);
  }
  return done;
}

function facingOf(normals: Float32Array, first: number): number {
  const sum = [0, 1, 2].map((axis) => normals[first + axis]! + normals[first + 3 + axis]! + normals[first + 6 + axis]!) as [number, number, number];
  const axis = [0, 1, 2].reduce((best, one) => (Math.abs(sum[one]!) > Math.abs(sum[best]!) ? one : best), 0);
  return axis * 2 + (sum[axis]! < 0 ? 1 : 0);
}

function chooseSpeakers(patches: readonly Uint32Array[], count: number): readonly Uint8Array[] {
  const [sizes, passed] = [new Uint32Array(count), new Uint32Array(count)];
  for (const own of patches) for (const patch of own) sizes[patch]! += 1;
  return patches.map((own) => Uint8Array.from(own, (patch) => {
    const place = passed[patch]!;
    passed[patch] = place + 1;
    const turn = (step: number): number => Math.floor(((step + 0.5) * sizes[patch]!) / SPEAKERS);
    return Array.from({ length: SPEAKERS }, (_, step) => (turn(step) === place ? 1 << step : 0)).reduce((sum, half) => sum + half);
  }));
}

export function layOutPatches(shapes: readonly LightShape[], wide: number, high: number): PatchLayout {
  const room = Math.floor(wide / PATCH_CELL) * Math.floor(high / PATCH_CELL);
  for (let side = PATCH; ; side *= GROWTH) {
    const known = new Map<string, number>();
    const patches = shapes.map(({ positions, normals }, shape) => Uint32Array.from({ length: positions.length / 9 }, (_, triangle) => {
      const first = triangle * 9;
      const cell = [0, 1, 2].map((axis) => Math.floor((positions[first + axis]! + positions[first + 3 + axis]! + positions[first + 6 + axis]!) / 3 / side));
      const key = `${shape} ${facingOf(normals, first)} ${cell.join()}`;
      const patch = known.get(key) ?? known.size;
      known.set(key, patch);
      return patch;
    }));
    if (known.size <= Math.max(room, shapes.length * 6)) return { patches, speakers: chooseSpeakers(patches, known.size), count: known.size };
  }
}
