import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Document, NodeIO, type Material } from '@gltf-transform/core';
import { importModel } from '../src/asset-pipeline/import.ts';

export type Box = readonly [low: readonly [number, number, number], high: readonly [number, number, number]];

export const SHELF = { wide: 1, deep: 0.36, tall: 1.6, boards: [0, 0.4, 0.8, 1.2, 1.58], board: 0.02 };

const FACES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].flatMap(([axis, across, up]) => [-1, 1].map((side) => ({ axis: axis!, across: across!, up: up!, side })));

function buildFaces(boxes: readonly Box[]): { readonly positions: Float32Array<ArrayBuffer>; readonly normals: Float32Array<ArrayBuffer>; readonly indices: Uint16Array<ArrayBuffer> } {
  const [positions, normals, indices]: [number[], number[], number[]] = [[], [], []];
  for (const box of boxes) {
    for (const { axis, across, up, side } of FACES) {
      const first = positions.length / 3;
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([right, high]) => {
        const corner = [0, 0, 0];
        [corner[axis], corner[across], corner[up]] = [box[side > 0 ? 1 : 0]![axis]!, box[right!]![across]!, box[high!]![up]!];
        return corner;
      });
      positions.push(...corners.flat());
      normals.push(...corners.flatMap(() => [0, 1, 2].map((one) => (one === axis ? side : 0))));
      indices.push(...(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((step) => first + step));
    }
  }
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), indices: Uint16Array.from(indices) };
}

export async function writeShelf(home: string): Promise<void> {
  const { wide, deep, tall, boards, board } = SHELF;
  const [right, front] = [wide / 2, deep / 2];
  const boxes: readonly Box[] = [
    ...boards.map((height): Box => [[-right, height, -front], [right, height + board, front]]),
    [[-right - board, 0, -front], [-right, tall, front]],
    [[right, 0, -front], [right + board, tall, front]],
    [[-right, 0, -front - board], [right, tall, -front]],
  ];
  await writeBoxes(home, 'shelf', boxes, (paint) => paint.setBaseColorFactor([0.6, 0.6, 0.6, 1]));
}

export async function writeBoxes(home: string, name: string, boxes: readonly Box[], colour: (paint: Material) => Material): Promise<void> {
  const { positions, normals, indices } = buildFaces(boxes);
  const document = new Document();
  const buffer = document.createBuffer();
  const write = (type: 'VEC3' | 'SCALAR', values: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) => document.createAccessor().setType(type).setArray(values).setBuffer(buffer);
  const paint = colour(document.createMaterial('paint').setRoughnessFactor(1).setMetallicFactor(0));
  const faces = document.createPrimitive().setAttribute('POSITION', write('VEC3', positions)).setAttribute('NORMAL', write('VEC3', normals)).setIndices(write('SCALAR', indices)).setMaterial(paint);
  document.createScene().addChild(document.createNode(name).setMesh(document.createMesh(name).addPrimitive(faces)));
  const file = join(home, `${name}-original.glb`);
  await writeFile(file, await new NodeIO().writeBinary(document));
  await importModel({ file, home, name, source: 'made by a test', licence: 'CC0', height: null, budget: { triangles: 1000, texture: 64 } });
}
