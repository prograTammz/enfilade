import * as THREE from 'three/webgpu';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import { splitLongEdges } from '../asset-pipeline/split.ts';
import type { Fitting } from '../home-builder/fittings.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import { openModel } from './models.ts';

export interface Furniture {
  readonly placed: readonly PlacedItem[];
  readonly files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
  readonly made: ReadonlyMap<string, readonly MadePart[]>;
  readonly fittings: readonly Fitting[];
}

export interface Piece {
  readonly geometry: THREE.BufferGeometry;
  readonly coarse: THREE.BufferGeometry;
  readonly place: THREE.Matrix4;
  readonly material: THREE.MeshStandardMaterial | null;
  readonly part: MadePart | null;
  readonly isTwoSided: boolean;
}

export type FindPieces = (one: PlacedItem) => readonly Piece[];

const LONGEST_EDGE = 0.15;

export function findPlace({ item: { at }, low, way: [cos, sin] }: PlacedItem): THREE.Matrix4 {
  return new THREE.Matrix4().set(cos, 0, -sin, at[0], 0, 1, 0, low, sin, 0, cos, at[1], 0, 0, 0, 1);
}

function refine(geometry: THREE.BufferGeometry, place: THREE.Matrix4): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const corner = new THREE.Vector3();
  const positions = Array.from({ length: position.count }, (_, index) => corner.fromBufferAttribute(position, index).applyMatrix4(place).toArray()).flat();
  const { indices, parents } = splitLongEdges(positions, geometry.getIndex()!.array, LONGEST_EDGE);
  if (parents.length === 0) return geometry;
  const fine = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const { count, itemSize } = attribute;
    const values = new Float32Array((count + parents.length) * itemSize);
    for (let index = 0; index < count * itemSize; index += 1) values[index] = attribute.getComponent(Math.floor(index / itemSize), index % itemSize);
    parents.forEach(([a, b], child) => {
      for (let part = 0; part < itemSize; part += 1) values[(count + child) * itemSize + part] = (values[a * itemSize + part]! + values[b * itemSize + part]!) / 2;
    });
    fine.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
  }
  return fine.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices), 1));
}

function openPart(part: MadePart): Piece {
  const { positions, normals, places, colours, indices, look } = part;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
  if (colours) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex([...indices]);
  const place = new THREE.Matrix4();
  return { geometry: refine(geometry, place), coarse: geometry, place, material: null, part, isTwoSided: look === 'sheer' };
}

export async function openPieces({ placed, files, made }: Furniture): Promise<FindPieces> {
  const models = new Map(await Promise.all([...files].map(async ([name, file]) => {
    const pieces = (await openModel(file)).map(({ geometry, material, matrixWorld }): Piece => {
      const own = material as THREE.MeshStandardMaterial;
      return { geometry: refine(geometry, matrixWorld), coarse: geometry, place: matrixWorld, material: own, part: null, isTwoSided: own.side === THREE.DoubleSide };
    });
    return [name, pieces] as const;
  })));
  const parts = new Map(placed.flatMap(({ item: { id } }) => (made.has(id) ? [[id, made.get(id)!.filter(({ look }) => look !== 'hidden').map(openPart)] as const] : [])));
  return ({ item: { id, model } }) => (model === undefined ? parts.get(id) : models.get(model)) ?? [];
}
