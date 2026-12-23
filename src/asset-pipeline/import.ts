import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { Logger, NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { modelFile, MODELS } from '../scene-contract/model-file.ts';
import { findSizeWarning, type Size } from './real-size.ts';
import { settle } from './settle.ts';
import { shrink, type Budget } from './shrink.ts';
import { countTriangles } from './triangles.ts';

export interface Wanted {
  readonly file: string;
  readonly home: string;
  readonly name: string;
  readonly source: string;
  readonly licence: string;
  readonly height: number | null;
  readonly budget: Budget;
}

export interface ModelRecord {
  readonly name: string;
  readonly source: string;
  readonly licence: string;
  readonly original: { readonly file: string; readonly sha256: string; readonly triangles: number };
  readonly size: Size;
  readonly triangles: number;
  readonly bytes: number;
}

export interface Imported {
  readonly record: ModelRecord;
  readonly out: string;
  readonly warnings: readonly string[];
}

const createIO = (): NodeIO => new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function findBudgetWarnings(model: Document, name: string, { triangles, texture }: Budget): readonly string[] {
  const count = countTriangles(model);
  const largest = Math.max(0, ...model.getRoot().listTextures().flatMap((picture) => picture.getSize() ?? []));
  return [
    ...(count > triangles ? [`${name} still has ${count} triangles, over the budget of ${triangles}. Choose a simpler model.`] : []),
    ...(largest > texture ? [`${name} still has a picture ${largest} pixels wide, over the budget of ${texture}.`] : []),
  ];
}

export async function importModel({ file, home, name, source, licence, height, budget }: Wanted): Promise<Imported> {
  const out = join(home, modelFile(name));
  if (resolve(out) === resolve(file)) throw new Error(`${file} would be replaced by its own smaller copy. Keep the original somewhere else.`);
  const io = createIO();
  const [model, original] = await Promise.all([io.read(file), readFile(file)]);
  const before = countTriangles(model);
  const size = await settle(model, height);
  await shrink(model, budget);
  const content = await io.writeBinary(model);
  const record: ModelRecord = {
    name,
    source,
    licence,
    original: { file: basename(file), sha256: createHash('sha256').update(original).digest('hex'), triangles: before },
    size: size.map((length) => Number(length.toFixed(4))) as unknown as Size,
    triangles: countTriangles(model),
    bytes: content.length,
  };
  await mkdir(join(home, MODELS), { recursive: true });
  await Promise.all([writeFile(out, content), writeFile(join(home, MODELS, `${name}.json`), `${JSON.stringify(record, null, 2)}\n`)]);
  const sizeWarning = findSizeWarning(name, record.size);
  return { record, out, warnings: [...(sizeWarning ? [sizeWarning] : []), ...findBudgetWarnings(model, name, budget)] };
}
