import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildColumns, type Columns } from '../home-builder/columns.ts';
import { FINE_CELL, findFitProblems } from '../home-builder/fit.ts';
import { placeItems, type PlacedItem } from '../home-builder/items.ts';
import { readShape, type Shape } from '../home-builder/model-shape.ts';
import { toShape } from '../asset-pipeline/made-shape.ts';
import { openWorkshop } from '../asset-pipeline/make.ts';
import { findHoles } from '../home-builder/openings.ts';
import { findBlockedRooms } from '../navigation/reach.ts';
import { chooseStart } from '../navigation/walker.ts';
import { buildItemBlocks, buildSolids } from '../physics/solids.ts';
import type { Home, Problem } from '../scene-contract/home.ts';
import { modelFile, MODELS } from '../scene-contract/model-file.ts';
import { findSimilar } from '../scene-contract/names.ts';

async function readModel(name: string, folder: string): Promise<Shape | 'missing' | 'broken'> {
  const bytes = await readFile(join(folder, modelFile(name))).catch(() => null);
  if (!bytes) return 'missing';
  return readShape(bytes).catch(() => 'broken' as const);
}

async function describeModel(name: string, state: 'missing' | 'broken', folder: string): Promise<Omit<Problem, 'item'>> {
  const again = `enfilade import <model.glb> ${folder} --name ${name} --source <where it is from> --licence <its licence>`;
  if (state === 'broken') return { problem: `The model ${modelFile(name)} cannot be read.`, fix: `Import it again: ${again}` };
  const names = (await readdir(join(folder, MODELS)).catch(() => [])).filter((file) => file.endsWith('.glb')).map((file) => file.slice(0, -4));
  const similar = findSimilar(name, names);
  return { problem: `The model ${modelFile(name)} is missing.`, fix: `${similar ? `Did you mean "${similar}"? If not, import it` : 'Import it'}: ${again}` };
}

export async function checkFurniture(home: Home, folder: string): Promise<readonly Problem[]> {
  const names = [...new Set(home.items.flatMap(({ model }) => model ?? []))];
  const models = new Map(await Promise.all(names.map(async (name) => [name, await readModel(name, folder)] as const)));
  const shapes = new Map([...models].filter((entry): entry is [string, Shape] => typeof entry[1] !== 'string'));
  const unread = await Promise.all(
    home.items.map(async ({ id, model }): Promise<readonly Problem[]> => {
      const state = model === undefined ? undefined : models.get(model);
      return model !== undefined && typeof state === 'string' ? [{ item: id, ...(await describeModel(model, state, folder)) }] : [];
    }),
  );
  const holes = findHoles(home);
  const { shapeOf, made } = openWorkshop(new Map([...shapes].map(([name, shape]) => [name, buildColumns(shape)])));
  const placed = placeItems(home.items, shapeOf);
  const fine = new Map<string, Columns>();
  const fineOf = ({ item: { id, model } }: PlacedItem): Columns => {
    const known = fine.get(model ?? id) ?? buildColumns(model === undefined ? toShape(made.get(id)!) : shapes.get(model)!, FINE_CELL);
    fine.set(model ?? id, known);
    return known;
  };
  return [...unread.flat(), ...findFitProblems(home, placed, fineOf), ...findBlockedRooms(home, buildSolids(home, holes), placed.flatMap(buildItemBlocks), chooseStart(home, holes).place)];
}
