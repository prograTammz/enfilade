import type { Vec3 } from '../home-builder/surface.ts';
import type { Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf } from '../scene-contract/plan.ts';

export interface ProbeRoom {
  readonly id: string;
  readonly low: Vec3;
  readonly perMetre: Vec3;
  readonly last: Vec3;
  readonly first: number;
}

export interface ProbeLayout {
  readonly size: Vec3;
  readonly rooms: readonly ProbeRoom[];
  readonly places: readonly Vec3[];
  readonly cells: Int32Array;
}

export const SLOTS = 7;
export const NOWHERE = -1;

const GAP = 0.25;
const FROM_WALL = 0.08;
const LARGEST_SIDE = 2048;
const ROUNDING = 1e-6;
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const WAYS = [1, -1] as const;

export const FACINGS: readonly Vec3[] = [
  ...WAYS.flatMap((x) => WAYS.flatMap((y) => WAYS.map((z): Vec3 => [x, y, z]))),
  ...WAYS.flatMap((a) => WAYS.flatMap((b): readonly Vec3[] => [[0, a / GOLDEN, b * GOLDEN], [a / GOLDEN, b * GOLDEN, 0], [b * GOLDEN, 0, a / GOLDEN]])),
].map(([x, y, z]): Vec3 => [x / Math.sqrt(3), y / Math.sqrt(3), z / Math.sqrt(3)]);

const SHARES = [1, 1 / 3, 1 / 3, 1 / 3, 1 / 15, 1 / 15, 1 / 15, 4 / 15, 4 / 5];

export const wavesAt = ([x, y, z]: Vec3): readonly number[] => [1, x, y, z, x * y, y * z, x * z, x * x - z * z, 3 * y * y - 1];

export function fitWaves(lights: ArrayLike<number>): readonly number[] {
  const waves = [0, 1, 2].map((channel) =>
    SHARES.map((share, wave) => FACINGS.reduce((sum, facing, index) => sum + lights[index * 3 + channel]! * wavesAt(facing)[wave]!, 0) / FACINGS.length / share),
  );
  return [...waves.flatMap((all) => all.slice(0, 4)), ...waves.flatMap((all) => all.slice(4, 8)), ...waves.map((all) => all[8]!), 0];
}

function clearanceAt(point: Point, { outline }: Room): number {
  const distance = Math.min(...sidesOf(outline).map((side) => distanceToSide(point, side)));
  return isInside(point, outline) ? distance : -distance;
}

function layOutRoom(room: Room, gap: number): Omit<ProbeRoom, 'first'> {
  const [across, back] = [0, 1].map((axis) => room.outline.map((corner) => corner[axis]!)) as [number[], number[]];
  const ranges = [[Math.min(...across), Math.max(...across)], [0, room.height], [Math.min(...back), Math.max(...back)]].map(([from, to]) => {
    const span = Math.max(to! - from! - FROM_WALL * 2, 0);
    const last = Math.ceil(span / gap - ROUNDING);
    return { low: from! + FROM_WALL, last, perMetre: last > 0 ? last / span : 0 };
  });
  const each = (part: 'low' | 'last' | 'perMetre'): Vec3 => [ranges[0]![part], ranges[1]![part], ranges[2]![part]];
  return { id: room.id, low: each('low'), last: each('last'), perMetre: each('perMetre') };
}

function measure(rooms: readonly Room[], gap: number): { readonly size: Vec3; readonly laidOut: readonly ProbeRoom[] } {
  let deep = 0;
  const laidOut = rooms.map((room): ProbeRoom => {
    const own = layOutRoom(room, gap);
    deep += own.last[2] + 1;
    return { ...own, first: deep - own.last[2] - 1 };
  });
  return { size: [Math.max(...laidOut.map(({ last }) => last[0] + 1)), Math.max(...laidOut.map(({ last }) => last[1] + 1)), deep], laidOut };
}

export function layOutProbes(rooms: readonly Room[]): ProbeLayout {
  let gap = GAP;
  let { size, laidOut } = measure(rooms, gap);
  while (Math.max(size[0], size[1] * SLOTS, size[2]) > LARGEST_SIDE) ({ size, laidOut } = measure(rooms, (gap *= 1.25)));
  const places: Vec3[] = [];
  const cells = new Int32Array(size[0] * size[1] * size[2]).fill(NOWHERE);
  laidOut.forEach(({ low, last, perMetre, first }, index) => {
    const place = (count: number, axis: 0 | 1 | 2): number => low[axis] + (perMetre[axis] > 0 ? count / perMetre[axis] : 0);
    const columns = Array.from({ length: (last[0] + 1) * (last[2] + 1) }, (_, column) => {
      const [across, back] = [column % (last[0] + 1), Math.floor(column / (last[0] + 1))];
      const point: Point = [place(across, 0), place(back, 2)];
      return { across, back, point, clearance: clearanceAt(point, rooms[index]!) };
    });
    const enough = Math.min(FROM_WALL - ROUNDING, Math.max(...columns.map(({ clearance }) => clearance)));
    const used = columns.filter(({ clearance }) => clearance >= enough).map((column) => {
      const from = places.length;
      for (let up = 0; up <= last[1]; up += 1) places.push([column.point[0], place(up, 1), column.point[1]]);
      return { ...column, from };
    });
    for (const { across, back, point } of columns) {
      const apart = ({ point: other }: { readonly point: Point }): number => Math.hypot(other[0] - point[0], other[1] - point[1]);
      const nearest = used.reduce((best, one) => (apart(one) < apart(best) ? one : best));
      for (let up = 0; up <= last[1]; up += 1) cells[((first + back) * size[1] + up) * size[0] + across] = nearest.from + up;
    }
  });
  return { size, rooms: laidOut, places, cells };
}
