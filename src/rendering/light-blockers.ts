import * as THREE from 'three/webgpu';
import { layOutPatches, PATCH_CELL, type LightShape } from './light-patches.ts';

export const BUILDING_SHARE = 0.5;

const LEVELS = 15;
const LISTENING = [1, 2] as const;
const HALVES = [[0, 0, PATCH_CELL, 0, 0, PATCH_CELL], [PATCH_CELL, PATCH_CELL, 0, PATCH_CELL, PATCH_CELL, 0]] as const;

interface Turned {
  readonly shape: LightShape;
  readonly triangle: number;
  readonly places: readonly number[];
}

const levelOf = (part: number): number => Math.round(Math.sqrt(Math.min(Math.max(part, 0), 1)) * LEVELS);

function buildTriangles(turned: readonly Turned[], material: THREE.Material): THREE.Mesh {
  const [positions, normals, spots] = [new Float32Array(turned.length * 9), new Float32Array(turned.length * 9), new Float32Array(turned.length * 6)];
  turned.forEach(({ shape, triangle, places }, index) => {
    positions.set(shape.positions.subarray(triangle * 9, triangle * 9 + 9), index * 9);
    normals.set(shape.normals.subarray(triangle * 9, triangle * 9 + 9), index * 9);
    spots.set(places, index * 6);
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, each] of [['position', positions, 3], ['normal', normals, 3], ['uv1', spots, 2]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(values, each));
  return new THREE.Mesh(geometry, material);
}

export function buildBlockers(shapes: readonly LightShape[], size: number): readonly THREE.Mesh[] {
  const [wide, high] = [size, Math.floor(size * (1 - BUILDING_SHARE))];
  const across = Math.floor(wide / PATCH_CELL);
  const { patches, speakers } = layOutPatches(shapes, wide, high);
  const placeIn = (patch: number, texels: readonly number[]): readonly number[] => {
    const corner = [(patch % across) * PATCH_CELL, size - high + Math.floor(patch / across) * PATCH_CELL] as const;
    return texels.map((texel, axis) => (texel + corner[axis % 2 as 0 | 1]) / size);
  };
  const triangles = shapes.flatMap((shape, index) => Array.from({ length: shape.colours.length / 3 }, (_, triangle) => {
    const levels = [0, 1, 2].map((channel) => levelOf(shape.colours[triangle * 3 + channel]!));
    const [patch, spot] = [patches[index]![triangle]!, LISTENING[triangle % 2 as 0 | 1]];
    return { shape, triangle, places: placeIn(patch, new Array(6).fill(spot)), levels, key: `${levels.join()} ${shape.isTwoSided}` };
  }));
  const blockers = [...Map.groupBy(triangles, ({ key }) => key).values()].map((group) => {
    const [red, green, blue] = group[0]!.levels.map((level) => (level / LEVELS) ** 2) as [number, number, number];
    return buildTriangles(group, new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(red, green, blue), metalness: 0, side: group[0]!.shape.isTwoSided ? THREE.DoubleSide : THREE.FrontSide }));
  });
  const measured = shapes.flatMap((shape, index) => Array.from(speakers[index]!, (halves, triangle) => HALVES.flatMap((half, step) => (halves & (1 << step) ? [{ shape, triangle, places: placeIn(patches[index]![triangle]!, half) }] : []))).flat());
  return measured.length > 0 ? [...blockers, buildTriangles(measured, new THREE.MeshBasicNodeMaterial({ visible: false }))] : blockers;
}

export function shrinkPlaces(mesh: THREE.Mesh): THREE.Mesh {
  const places = mesh.geometry.getAttribute('uv1') as THREE.BufferAttribute;
  for (let corner = 0; corner < places.count; corner += 1) places.setXY(corner, places.getX(corner) * BUILDING_SHARE, places.getY(corner) * BUILDING_SHARE);
  return mesh;
}
