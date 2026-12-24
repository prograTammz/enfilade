import * as THREE from 'three/webgpu';
import { expect, test } from 'vitest';
import { buildHome } from '../home-builder/build-home.ts';
import { layOutLight, LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { loadFurniture } from '../runtime/load-furniture.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { buildFurniture } from './furniture.ts';
import { createReflections } from './reflections.ts';
import { createRoomLight } from './room-light.ts';
import { createSwitches } from './switches.ts';
import { createSun } from './sun.ts';

const HOME = {
  format: 1,
  rooms: [{ id: 'room', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.7, floor: 'oak' }],
  openings: [],
  materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }],
  items: [
    { id: 'near', make: { kind: 'shower-screen', width: 0.9, tall: 2, material: 'oak', metal: 'oak' }, room: 'room', at: [2, 3], turn: 0 },
    { id: 'far', make: { kind: 'shower-screen', width: 0.9, tall: 2, material: 'oak', metal: 'oak' }, room: 'room', at: [3, 1], turn: 90 },
  ],
};

test('three.js finds see-through pieces where they stand, so it can draw the farthest first', async () => {
  const home = checkHome(JSON.stringify(HOME)).home!;
  const furniture = await loadFurniture(home, () => Promise.reject(new Error('no files')), () => {});
  const material = new THREE.MeshStandardNodeMaterial();
  const building = buildHome(home);
  const light = createRoomLight(home.rooms, building, layOutLight(building.surfaces, LIGHT_SIZE), null, createSwitches(home, new Set()));
  const { meshes: pieces } = await buildFurniture(furniture, light, createSun(null, home.rooms, []), createReflections(home.rooms, () => [2, 1.3, 2]), { add: () => {} }, () => material);
  const glass = pieces.filter(({ material: used }) => (used as THREE.Material).transparent);
  const places = glass.map((piece) => {
    piece.updateMatrixWorld();
    piece.geometry.computeBoundingSphere();
    const { x, z } = piece.geometry.boundingSphere!.center.clone().applyMatrix4(piece.matrixWorld);
    return [piece.name, Math.round(x), Math.round(z)];
  });
  expect(places).toEqual([['near', 2, 3], ['far', 3, 1]]);
});
