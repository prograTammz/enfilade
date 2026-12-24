import { expect, test } from 'vitest';
import type { Material, Mesh } from 'three/webgpu';
import { buildBlockers } from './light-blockers.ts';
import { layOutPatches, PATCH_CELL, type LightShape } from './light-patches.ts';

const SIZE = 300;

const shape: LightShape = {
  positions: Float32Array.from([0, 0.001, 0.002, 0.5, 2, 2.001].flatMap((x) => [x, 0, 0, x + 0.001, 0, 0, x, 0, 0.001])),
  normals: Float32Array.from({ length: 54 }, (_, index) => (index % 3 === 1 ? 1 : 0)),
  colours: new Float32Array(18).fill(0.5),
  isTwoSided: false,
};
const meshes = buildBlockers([shape], SIZE);
const isMeasuring = (mesh: Mesh): boolean => !(mesh.material as Material).visible;
const placesOf = (mesh: Mesh): readonly number[] => Array.from(mesh.geometry.getAttribute('uv1').array, (place) => place * SIZE);

test('every patch is measured over its whole cell, so no light of a neighbour is mixed in', () => {
  const places = meshes.filter(isMeasuring).flatMap(placesOf);
  const areas = Array.from({ length: places.length / 6 }, (_, index) => {
    const [ax, ay, bx, by, cx, cy] = places.slice(index * 6, index * 6 + 6) as [number, number, number, number, number, number];
    return Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
  });
  expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(layOutPatches([shape], SIZE, SIZE / 2).count * PATCH_CELL ** 2, 1);
});

test('light is read at least a texel away from the edge of a cell', () => {
  for (const place of meshes.filter((mesh) => !isMeasuring(mesh)).flatMap(placesOf)) {
    const inCell = Math.round((place % PATCH_CELL) * 1000) / 1000;
    expect(inCell).toBeGreaterThanOrEqual(1);
    expect(inCell).toBeLessThanOrEqual(PATCH_CELL - 1);
  }
});

test('measuring triangles block no light a second time', () => {
  const blocking = meshes.filter((mesh) => !isMeasuring(mesh)).reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count / 3, 0);
  expect(blocking).toBe(6);
});
