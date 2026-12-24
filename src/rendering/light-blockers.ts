import * as THREE from 'three/webgpu';
import { layOutPatches, PATCH_CELL, type LightShape } from './light-patches.ts';

export const BUILDING_SHARE = 0.5;

const LEVELS = 15;
const LISTENING = 1;

const levelOf = (part: number): number => Math.round(Math.sqrt(Math.min(Math.max(part, 0), 1)) * LEVELS);

export function buildBlockers(shapes: readonly LightShape[], size: number): readonly THREE.Mesh[] {
  const [wide, high] = [size, Math.floor(size * (1 - BUILDING_SHARE))];
  const across = Math.floor(wide / PATCH_CELL);
  const { patches, speakers } = layOutPatches(shapes, wide, high);
  const triangles = shapes.flatMap(({ colours, isTwoSided }, shape) => Array.from({ length: colours.length / 3 }, (_, triangle) => {
    const levels = [0, 1, 2].map((channel) => levelOf(colours[triangle * 3 + channel]!));
    return { shape, triangle, key: `${levels.join()} ${isTwoSided}`, levels, isTwoSided };
  }));
  return [...Map.groupBy(triangles, ({ key }) => key).values()].map((group) => {
    const [positions, normals, places] = [new Float32Array(group.length * 9), new Float32Array(group.length * 9), new Float32Array(group.length * 6)];
    group.forEach(({ shape, triangle }, index) => {
      positions.set(shapes[shape]!.positions.subarray(triangle * 9, triangle * 9 + 9), index * 9);
      normals.set(shapes[shape]!.normals.subarray(triangle * 9, triangle * 9 + 9), index * 9);
      const patch = patches[shape]![triangle]!;
      const [x, y] = [(patch % across) * PATCH_CELL, size - high + Math.floor(patch / across) * PATCH_CELL];
      const spots = speakers[shape]![triangle] === 1 ? [0, 0, PATCH_CELL, 0, 0, PATCH_CELL] : [LISTENING, LISTENING, LISTENING, LISTENING, LISTENING, LISTENING];
      places.set(spots.map((texel, axis) => (texel + (axis % 2 === 0 ? x : y)) / size), index * 6);
    });
    const geometry = new THREE.BufferGeometry();
    for (const [name, values, each] of [['position', positions, 3], ['normal', normals, 3], ['uv1', places, 2]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(values, each));
    const { levels, isTwoSided } = group[0]!;
    const [red, green, blue] = levels.map((level) => (level / LEVELS) ** 2) as [number, number, number];
    return new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(red, green, blue), metalness: 0, side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide }));
  });
}

export function shrinkPlaces(mesh: THREE.Mesh): THREE.Mesh {
  const places = mesh.geometry.getAttribute('uv1') as THREE.BufferAttribute;
  for (let corner = 0; corner < places.count; corner += 1) places.setXY(corner, places.getX(corner) * BUILDING_SHARE, places.getY(corner) * BUILDING_SHARE);
  return mesh;
}
