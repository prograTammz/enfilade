import * as THREE from 'three/webgpu';
import { buildDoorBoxes, type Leaf } from '../home-builder/doors.ts';
import { lightCoordinates, type LightLayout } from '../home-builder/light-layout.ts';
import { toFlat, type Surface } from '../home-builder/surface.ts';
import { LEAF_THICKNESS, turnLeaf, type Swing } from '../scene-contract/doors.ts';
import type { FindMaterial } from './materials.ts';
import { SHADOW_LAYER } from './sun.ts';

const BLOCKER = 'shadow-of-door';
const INTO_WALL = 0.04;

export function buildMeshes(surfaces: readonly Surface[], layout: LightLayout, findMaterial: FindMaterial): readonly THREE.Mesh[] {
  return [...Map.groupBy(surfaces, ({ finish }) => finish)].map(([finish, group]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(group.flatMap(({ corners }) => corners.flat()), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap(() => frame.normal)), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap((corner) => toFlat(frame, corner))), 2));
    geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(group.flatMap((surface) => surface.corners.flatMap((corner) => lightCoordinates(surface, layout, corner))), 2));
    const mesh = new THREE.Mesh(geometry, findMaterial(finish));
    mesh.name = finish;
    mesh.receiveShadow = true;
    return mesh;
  });
}

function lightDoor(mesh: THREE.Mesh, swing: Swing, { front, back }: Leaf, layout: LightLayout, side: number): void {
  const { position } = mesh.geometry.attributes as { position: THREE.BufferAttribute };
  const places = Array.from({ length: position.count }, (_, index) => {
    const [across, up, deep] = [0, 1, 2].map((axis) => position.getComponent(index, axis) + mesh.position.getComponent(axis)) as [number, number, number];
    const face = deep * side < LEAF_THICKNESS / 2 ? front : back;
    return lightCoordinates(face, layout, [swing.hinge[0] + swing.closed[0] * across, up, swing.hinge[1] + swing.closed[1] * across]);
  });
  mesh.geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(places.flat(), 2));
}

export function buildDoor(swing: Swing, leaf: Leaf, layout: LightLayout, findMaterial: FindMaterial): THREE.Group {
  const group = new THREE.Group();
  const { along, deep } = turnLeaf(swing, 0);
  const side = Math.sign(deep[1] * along[0] - deep[0] * along[1]);
  for (const { finish, centre, size } of buildDoorBoxes(swing)) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), findMaterial(finish));
    mesh.receiveShadow = true;
    mesh.position.set(centre[0], centre[1], centre[2] * side);
    lightDoor(mesh, swing, leaf, layout, side);
    group.add(mesh);
  }
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(swing.width, swing.height, LEAF_THICKNESS), new THREE.MeshBasicNodeMaterial());
  blocker.position.set(swing.width / 2, swing.height / 2, (LEAF_THICKNESS / 2) * side);
  blocker.name = BLOCKER;
  blocker.castShadow = true;
  blocker.layers.set(SHADOW_LAYER);
  group.add(blocker);
  group.position.set(swing.hinge[0], 0, swing.hinge[1]);
  turnDoor(group, swing, 0);
  return group;
}

export function turnDoor(door: THREE.Group, swing: Swing, turn: number): void {
  const { along } = turnLeaf(swing, turn);
  door.rotation.y = Math.atan2(-along[1], along[0]);
  const intoWall = turn === 0 ? INTO_WALL * 2 : 0;
  door.getObjectByName(BLOCKER)!.scale.set(1 + intoWall / swing.width, 1 + intoWall / swing.height, 1);
}
