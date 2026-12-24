import type { Columns } from '../home-builder/columns.ts';
import type { Fitting } from '../home-builder/fittings.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import { findHoles } from '../home-builder/openings.ts';
import type { Home } from '../scene-contract/home.ts';
import { buildFittings } from './fittings.ts';
import { joinParts, type MadePart } from './made-shape.ts';
import { buildTrim } from './trim.ts';
import { buildWindowFrame } from './window-frame.ts';

export interface Fitted {
  readonly placed: readonly PlacedItem[];
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

const NOTHING_IN_THE_WAY: Columns = { cell: 1, wide: 1, deep: 1, spans: [[]], outline: [], top: 1 };

const SMALL: Columns = { ...NOTHING_IN_THE_WAY, cell: 0.1, top: 0.1 };

export function fitOutRooms(home: Home, fittings: readonly Fitting[]): Fitted {
  const holes = findHoles(home);
  const parts = buildTrim(home).map(({ room, parts: trim }) => ({ room, id: `${room}/fitted`, parts: joinParts([...trim, ...holes.filter((hole) => hole.room.id === room).flatMap(buildWindowFrame)]) })).filter((one) => one.parts.length > 0).map((one) => ({ ...one, columns: NOTHING_IN_THE_WAY }));
  const small = buildFittings(fittings).map(({ room, parts: own }) => ({ room, id: `${room}/fittings`, parts: own, columns: SMALL }));
  const all = [...parts, ...small];
  return {
    placed: all.map(({ id, room, columns }) => ({ item: { id, room, at: [0, 0], turn: 0 }, columns, way: [1, 0], low: 0, supported: 1 })),
    made: new Map(all.map((one) => [one.id, one.parts])),
  };
}
