import type { Curtain, Item, Point, Room } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import type { Building } from './build-home.ts';
import { findDaylight } from './daylight.ts';
import type { Hole } from './openings.ts';

export interface Cover {
  readonly curtain: string;
  readonly lets: number;
  readonly material: string;
  sharesAt(share: number): readonly [from: number, to: number];
}

export interface DaySource {
  readonly rooms: readonly string[];
  readonly windows: readonly string[];
  readonly covers: readonly Cover[];
}

const NEAR_WALL = 0.5;
const PARALLEL = 0.99;

type Closer = Item & { readonly make: Curtain & Required<Pick<Curtain, 'closes'>> };

const isCloser = (item: Item): item is Closer => item.make?.kind === 'curtain' && item.make.closes !== undefined;

function findCover({ id, at, turn, make: { width, material, closes } }: Closer, { near: [start, end] }: Hole): Cover | null {
  const [cos, sin] = wayOf(turn);
  const wall: Point = [end[0] - start[0], end[1] - start[1]];
  const squared = wall[0] * wall[0] + wall[1] * wall[1];
  const length = Math.sqrt(squared);
  const along = (cos * wall[0] + sin * wall[1]) / length;
  const off = Math.abs((at[0] - start[0]) * wall[1] - (at[1] - start[1]) * wall[0]) / length;
  if (Math.abs(along) < PARALLEL || off > NEAR_WALL) return null;
  const shareOf = (x: number): number => ((at[0] + cos * x - start[0]) * wall[0] + (at[1] + sin * x - start[1]) * wall[1]) / squared;
  const [stays, way] = closes.stays === 'left' ? [-width / 2, 1] : [width / 2, -1];
  const sharesAt = (share: number): readonly [number, number] => {
    const [a, b] = [shareOf(stays), shareOf(stays + way * (width + (closes.to - width) * share))].map((one) => Math.min(Math.max(one, 0), 1)) as [number, number];
    return a < b ? [a, b] : [b, a];
  };
  const [from, to] = sharesAt(1);
  return to > from ? { curtain: id, lets: closes.lets, material, sharesAt } : null;
}

function joinedLength(parts: readonly (readonly [number, number])[]): number {
  let [reached, sum] = [0, 0];
  for (const [from, to] of parts.toSorted((a, b) => a[0] - b[0])) {
    sum += Math.max(to - Math.max(from, reached), 0);
    reached = Math.max(reached, to);
  }
  return sum;
}

export function findShut({ covers }: Pick<DaySource, 'covers'>, shareOf: (curtain: string) => number): number {
  const covered = (at: (cover: Cover) => number): number => joinedLength(covers.map((cover) => cover.sharesAt(at(cover))));
  const [open, now] = [covered(() => 0), covered(({ curtain }) => shareOf(curtain))];
  return open < 1 ? Math.max(now - open, 0) / (1 - open) : 0;
}

export function findDaySources(rooms: readonly Room[], items: readonly Item[], building: Pick<Building, 'holes' | 'swings'>): readonly DaySource[] {
  const closers = items.filter(isCloser);
  return findDaylight(rooms, building).sources.flatMap((group): readonly DaySource[] => {
    const windows = building.holes.filter(({ opening, room, beyond }) => group.includes(room.id) && !beyond && opening.kind !== 'door');
    const covered = windows.map((hole) => ({ rooms: group, windows: [hole.opening.id], covers: closers.filter(({ room }) => room === hole.room.id).flatMap((closer) => findCover(closer, hole) ?? []) }));
    const [apart, plain] = [covered.filter(({ covers }) => covers.length > 0), covered.filter(({ covers }) => covers.length === 0)];
    return [...(plain.length > 0 ? [{ rooms: group, windows: plain.flatMap((one) => one.windows), covers: [] }] : []), ...apart];
  });
}
