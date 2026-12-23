import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface Shape {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

interface PackedView {
  readonly buffer: number;
  readonly byteOffset?: number;
  readonly byteLength: number;
  readonly byteStride: number;
  readonly count: number;
  readonly mode: 'ATTRIBUTES' | 'TRIANGLES' | 'INDICES';
  readonly filter?: 'NONE';
}

interface ModelFile {
  readonly nodes: readonly { readonly mesh?: number; readonly translation?: readonly number[]; readonly scale?: readonly number[] }[];
  readonly meshes: readonly { readonly primitives: readonly { readonly indices: number; readonly attributes: { readonly POSITION: number } }[] }[];
  readonly accessors: readonly { readonly bufferView: number; readonly byteOffset?: number; readonly count: number; readonly componentType: number }[];
  readonly bufferViews: readonly { readonly byteStride?: number; readonly extensions?: { readonly EXT_meshopt_compression?: PackedView } }[];
}

const MAGIC = 0x46546c67;
const [HEADER, CHUNK_HEADER] = [12, 8];
const [SHORT, UNSIGNED_SHORT, UNSIGNED_INT] = [5122, 5123, 5125];
const LARGEST_SHORT = 32767;

function openFile(bytes: Uint8Array): { readonly file: ModelFile; readonly content: Uint8Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < HEADER + CHUNK_HEADER || view.getUint32(0, true) !== MAGIC) throw new Error('This is not a .glb file.');
  const length = view.getUint32(HEADER, true);
  const start = HEADER + CHUNK_HEADER;
  return { file: JSON.parse(new TextDecoder().decode(bytes.subarray(start, start + length))), content: bytes.subarray(start + length + CHUNK_HEADER) };
}

export async function readShape(bytes: Uint8Array): Promise<Shape> {
  await MeshoptDecoder.ready;
  const { file, content } = openFile(bytes);
  const unpack = (index: number): { readonly view: DataView; readonly stride: number; readonly count: number; readonly type: number } => {
    const { bufferView, byteOffset = 0, count, componentType } = file.accessors[index]!;
    const packed = file.bufferViews[bufferView]!.extensions?.EXT_meshopt_compression;
    if (!packed) throw new Error('This model was not made by "enfilade import".');
    const target = new Uint8Array(packed.count * packed.byteStride);
    const from = packed.byteOffset ?? 0;
    MeshoptDecoder.decodeGltfBuffer(target, packed.count, packed.byteStride, content.subarray(from, from + packed.byteLength), packed.mode, packed.filter);
    return { view: new DataView(target.buffer, byteOffset), stride: packed.byteStride, count, type: componentType };
  };
  const positions: number[] = [];
  const indices: number[] = [];
  for (const { mesh, translation = [0, 0, 0], scale = [1, 1, 1] } of file.nodes) {
    if (mesh === undefined) continue;
    for (const primitive of file.meshes[mesh]!.primitives) {
      const first = positions.length / 3;
      const places = unpack(primitive.attributes.POSITION);
      const corners = unpack(primitive.indices);
      if (places.type !== SHORT || ![UNSIGNED_SHORT, UNSIGNED_INT].includes(corners.type)) throw new Error('This model was not made by "enfilade import".');
      for (let index = 0; index < places.count; index += 1) {
        for (let axis = 0; axis < 3; axis += 1) positions.push((places.view.getInt16(index * places.stride + axis * 2, true) / LARGEST_SHORT) * scale[axis]! + translation[axis]!);
      }
      for (let index = 0; index < corners.count; index += 1) {
        indices.push(first + (corners.type === UNSIGNED_SHORT ? corners.view.getUint16(index * 2, true) : corners.view.getUint32(index * 4, true)));
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
