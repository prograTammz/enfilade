import type { Columns } from '../home-builder/columns.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import { findHoles } from '../home-builder/openings.ts';
import type { Home } from '../scene-contract/home.ts';
import { joinParts, type MadePart } from './made-shape.ts';
import { buildTrim } from './trim.ts';
import { buildWindowFrame } from './window-frame.ts';

export interface Fitted {
  readonly placed: readonly PlacedItem[];
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

const NOTHING_IN_THE_WAY: Columns = { cell: 1, wide: 1, deep: 1, spans: [[]], outline: [], top: 1 };

export function fitOutRooms(home: Home): Fitted {
  const holes = findHoles(home);
  const parts = buildTrim(home).map(({ room, parts: trim }) => ({ room, id: `${room}/fitted`, parts: joinParts([...trim, ...holes.filter((hole) => hole.room.id === room).flatMap(buildWindowFrame)]) })).filter((one) => one.parts.length > 0);
  return {
    placed: parts.map(({ id, room }) => ({ item: { id, room, at: [0, 0], turn: 0 }, columns: NOTHING_IN_THE_WAY, way: [1, 0], low: 0, supported: 1 })),
    made: new Map(parts.map((one) => [one.id, one.parts])),
  };
}
