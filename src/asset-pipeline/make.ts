import { buildColumns, type Columns } from '../home-builder/columns.ts';
import type { PlacedItem, ShapeOf } from '../home-builder/items.ts';
import type { Item } from '../scene-contract/home.ts';
import { makeBasin, makeShower, makeShowerScreen, makeTap, makeToilet } from './bathroom.ts';
import { makeBoard } from './board.ts';
import { makeBookPile, makeBooks } from './books.ts';
import { makeCabinets } from './cabinets.ts';
import { makeCurtain } from './curtain.ts';
import { makeFloorLamp, makeGlassTable, makeMirror } from './furnishings.ts';
import { toShape, type MadePart } from './made-shape.ts';
import { makeRug } from './rug.ts';
import { makeThrow } from './throw.ts';

export interface Workshop {
  readonly shapeOf: ShapeOf;
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

function make(item: Item, onto: PlacedItem | null): readonly MadePart[] | null {
  const wanted = item.make!;
  if (wanted.kind === 'rug') return makeRug(wanted, item.id);
  if (wanted.kind === 'curtain') return makeCurtain(wanted, item.id);
  if (wanted.kind === 'book-pile') return makeBookPile(wanted, item.id);
  if (wanted.kind === 'basin') return makeBasin(wanted);
  if (wanted.kind === 'tap') return makeTap(wanted);
  if (wanted.kind === 'toilet') return makeToilet(wanted);
  if (wanted.kind === 'shower') return makeShower(wanted);
  if (wanted.kind === 'shower-screen') return makeShowerScreen(wanted);
  if (wanted.kind === 'glass-table') return makeGlassTable(wanted);
  if (wanted.kind === 'floor-lamp') return makeFloorLamp(wanted);
  if (wanted.kind === 'mirror') return makeMirror(wanted);
  if (wanted.kind === 'cabinets') return makeCabinets(wanted, item.id);
  if (wanted.kind === 'board') return makeBoard(wanted);
  if (!onto) return null;
  return wanted.kind === 'books' ? makeBooks(wanted, item, onto) : makeThrow(wanted, item, onto);
}

export function openWorkshop(models: ReadonlyMap<string, Columns>): Workshop {
  const made = new Map<string, readonly MadePart[]>();
  return {
    made,
    shapeOf(item, onto) {
      if (item.model !== undefined) return models.get(item.model) ?? null;
      const parts = make(item, onto);
      if (!parts) return null;
      made.set(item.id, parts);
      return buildColumns(toShape(parts));
    },
  };
}
