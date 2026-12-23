import { openWorkshop } from '../asset-pipeline/make.ts';
import { buildColumns } from '../home-builder/columns.ts';
import { placeItems } from '../home-builder/items.ts';
import { readShape } from '../home-builder/model-shape.ts';
import type { Furniture } from '../rendering/furniture.ts';
import type { LoadFile } from '../rendering/pictures.ts';
import type { Home } from '../scene-contract/home.ts';
import { modelFile } from '../scene-contract/model-file.ts';
import type { Tell } from './loading.ts';

export async function loadFurniture({ items }: Home, load: LoadFile, tell: Tell): Promise<Furniture> {
  const names = [...new Set(items.flatMap(({ model }) => model ?? []))];
  let done = 0;
  const models = await Promise.all(
    names.map(async (name) => {
      const file = new Uint8Array(await (await load(modelFile(name))).arrayBuffer());
      const columns = buildColumns(await readShape(file));
      done += 1;
      tell(done / names.length);
      return { name, file, columns };
    }),
  );
  const { shapeOf, made } = openWorkshop(new Map(models.map(({ name, columns }) => [name, columns])));
  return { placed: placeItems(items, shapeOf), made, files: new Map(models.map(({ name, file }) => [name, file])) };
}
