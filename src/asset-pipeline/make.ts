import { buildColumns, type Columns } from '../home-builder/columns.ts';
import type { ShapeOf } from '../home-builder/items.ts';
import type { Item } from '../scene-contract/home.ts';
import { toShape, type MadePart } from './made-shape.ts';
import { makeRug } from './rug.ts';


export interface Workshop {
  readonly shapeOf: ShapeOf;
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
}

const make = ({ id, make: wanted }: Item): readonly MadePart[] => makeRug(wanted!, id);

export function openWorkshop(models: ReadonlyMap<string, Columns>): Workshop {
  const made = new Map<string, readonly MadePart[]>();
  return {
    made,
    shapeOf(item) {
      if (item.model !== undefined) return models.get(item.model) ?? null;
      const parts = make(item);
      made.set(item.id, parts);
      return buildColumns(toShape(parts));
    },
  };
}
