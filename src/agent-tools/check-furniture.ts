import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildColumns } from '../home-builder/columns.ts';
import { FINE_CELL, findFitProblems, type ModelShape } from '../home-builder/fit.ts';
import { placeItems } from '../home-builder/items.ts';
import { readShape } from '../home-builder/model-shape.ts';
import { findHoles } from '../home-builder/openings.ts';
import { findBlockedRooms } from '../navigation/reach.ts';
import { chooseStart } from '../navigation/walker.ts';
import { buildItemBlocks, buildSolids } from '../physics/solids.ts';
import type { Home, Problem } from '../scene-contract/home.ts';
import { modelFile, MODELS } from '../scene-contract/model-file.ts';
import { findSimilar } from '../scene-contract/names.ts';

async function readModel(name: string, folder: string): Promise<ModelShape | 'missing' | 'broken'> {
  const bytes = await readFile(join(folder, modelFile(name))).catch(() => null);
  if (!bytes) return 'missing';
  try {
    const shape = await readShape(bytes);
    return { coarse: buildColumns(shape), fine: buildColumns(shape, FINE_CELL) };
  } catch {
    return 'broken';
  }
}

async function describeModel(name: string, state: 'missing' | 'broken', folder: string): Promise<Omit<Problem, 'item'>> {
  const again = `enfilade import <model.glb> ${folder} --name ${name} --source <where it is from> --licence <its licence>`;
  if (state === 'broken') return { problem: `The model ${modelFile(name)} cannot be read.`, fix: `Import it again: ${again}` };
  const names = (await readdir(join(folder, MODELS)).catch(() => [])).filter((file) => file.endsWith('.glb')).map((file) => file.slice(0, -4));
  const similar = findSimilar(name, names);
  return { problem: `The model ${modelFile(name)} is missing.`, fix: `${similar ? `Did you mean "${similar}"? If not, import it` : 'Import it'}: ${again}` };
}

export async function checkFurniture(home: Home, folder: string): Promise<readonly Problem[]> {
  const names = [...new Set(home.items.map(({ model }) => model))];
  const models = new Map(await Promise.all(names.map(async (name) => [name, await readModel(name, folder)] as const)));
  const shapes = new Map([...models].filter((entry): entry is [string, ModelShape] => typeof entry[1] !== 'string'));
  const unread = await Promise.all(
    home.items.map(async ({ id, model }): Promise<readonly Problem[]> => {
      const state = models.get(model)!;
      return typeof state === 'string' ? [{ item: id, ...(await describeModel(model, state, folder)) }] : [];
    }),
  );
  const holes = findHoles(home);
  const placed = placeItems(home.items, new Map([...shapes].map(([name, { coarse }]) => [name, coarse])));
  return [...unread.flat(), ...findFitProblems(home, shapes), ...findBlockedRooms(home, buildSolids(home, holes), placed.flatMap(buildItemBlocks), chooseStart(home, holes).place)];
}
