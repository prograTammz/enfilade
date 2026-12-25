import type { Building } from './build-home.ts';
import type { Room } from '../scene-contract/home.ts';

export interface Daylight {
  readonly sources: readonly (readonly string[])[];
  readonly canBeShutOut: boolean;
  reachFrom(rooms: readonly string[], turns: readonly number[]): ReadonlyMap<string, number>;
}

interface Way {
  readonly rooms: readonly [string, string];
  readonly door: number | null;
}

export const openShare = (turn: number): number => Math.min((2 * turn ** 2) / (1 + turn ** 2), 1);

function findWays({ holes, swings }: Pick<Building, 'holes' | 'swings'>): readonly Way[] {
  const passages = holes.flatMap(({ opening, room, beyond }): readonly Way[] => (beyond && opening.kind !== 'door' ? [{ rooms: [room.id, beyond.room.id], door: null }] : []));
  const doors = swings.flatMap(({ room, beyond }, door): readonly Way[] => (beyond ? [{ rooms: [room.id, beyond.id], door }] : []));
  return [...passages, ...doors];
}

export function findDaylight(rooms: readonly Room[], building: Pick<Building, 'holes' | 'swings'>): Daylight {
  const ways = findWays(building);
  const reachFrom: Daylight['reachFrom'] = (from, turns) => {
    const shares = new Map(from.map((room) => [room, 1]));
    for (let step = 1; step < rooms.length; step += 1) {
      for (const { rooms: ends, door } of ways) {
        const share = door === null ? 1 : openShare(turns[door] ?? 0);
        for (const [near, far] of [ends, ends.toReversed()] as const) shares.set(far!, Math.max(shares.get(far!) ?? 0, (shares.get(near!) ?? 0) * share));
      }
    }
    return shares;
  };
  const hasSky = (room: string): boolean => building.holes.some(({ opening, room: own, beyond }) => own.id === room && !beyond && opening.kind !== 'door');
  const together = rooms.map(({ id }) => rooms.filter((other) => (reachFrom([id], []).get(other.id) ?? 0) > 0).map((other) => other.id));
  const groups = [...new Map(together.map((group) => [group.join('\n'), group])).values()];
  const sources = groups.filter((group) => group.some(hasSky));
  return { sources, canBeShutOut: sources.length > 0 && ways.some(({ door }) => door !== null), reachFrom };
}
