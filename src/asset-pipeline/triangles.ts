import type { Document, Primitive } from '@gltf-transform/core';
import { compactPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [FINEST, COARSEST] = [0.00002, 0.05];
const STEPS = 10;
const NORMAL_WEIGHT = 0.5;

interface Part {
  readonly primitive: Primitive;
  readonly indices: Uint32Array;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly scale: number;
}

const partsOf = (model: Document): readonly Primitive[] => model.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());

export const countTriangles = (model: Document): number =>
  partsOf(model).reduce((sum, part) => sum + (part.getIndices() ?? part.getAttribute('POSITION')!).getCount() / 3, 0);

function readPart(primitive: Primitive): Part {
  const positions = new Float32Array(primitive.getAttribute('POSITION')!.getArray()!);
  const normals = primitive.getAttribute('NORMAL')?.getArray();
  return {
    primitive,
    indices: new Uint32Array(primitive.getIndices()!.getArray()!),
    positions,
    normals: normals ? new Float32Array(normals) : new Float32Array(positions.length),
    scale: MeshoptSimplifier.getScale(positions, 3),
  };
}

function simplify({ indices, positions, normals, scale }: Part, metres: number): Uint32Array {
  const [simple] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, normals, 3, [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT], null, 0, metres / scale, ['Prune']);
  return simple;
}

export async function reduceTriangles(model: Document, most: number): Promise<void> {
  await model.transform(weld());
  if (countTriangles(model) <= most) return;
  await MeshoptSimplifier.ready;
  const parts = partsOf(model).map(readPart);
  const attempt = (metres: number): readonly Uint32Array[] => parts.map((part) => simplify(part, metres));
  const count = (all: readonly Uint32Array[]): number => all.reduce((sum, { length }) => sum + length / 3, 0);
  let [low, high] = [Math.log(FINEST), Math.log(COARSEST)];
  let best = attempt(COARSEST);
  for (let step = 0; step < STEPS; step += 1) {
    const middle = (low + high) / 2;
    const found = attempt(Math.exp(middle));
    if (count(found) > most) low = middle;
    else [high, best] = [middle, found];
  }
  for (const [index, { primitive }] of parts.entries()) {
    primitive.getIndices()!.setArray(best[index]!);
    if (best[index]!.length === 0) primitive.dispose();
    else compactPrimitive(primitive);
  }
}
