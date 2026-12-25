import * as THREE from 'three/webgpu';
import { buildRoundBox } from '../asset-pipeline/rounded.ts';
import { buildDoorBoxes, buildDoorGap, buildDoorStop, type Box, type Leaf } from '../home-builder/doors.ts';
import { lightCoordinates, type LightLayout } from '../home-builder/light-layout.ts';
import { toFlat, type Surface, type Vec3 } from '../home-builder/surface.ts';
import { LEAF_THICKNESS, turnLeaf, type Swing } from '../scene-contract/doors.ts';
import { SHADOW_LAYER } from './sun.ts';

export type FindRoomMaterial = (id: string, room: string, isOutside: boolean) => THREE.Material;

const BLOCKER = 'shadow-of-door';
const GAP = 'gap-around-door';
const GAP_COLOUR = 0x000000;
const INTO_WALL = 0.04;

export function buildMeshes(surfaces: readonly Surface[], layout: LightLayout, findMaterial: FindRoomMaterial): readonly THREE.Mesh[] {
  return [...Map.groupBy(surfaces, ({ finish, room, part }) => `${finish} ${room} ${part === 'outside'}`).values()].map((group) => {
    const { finish, room, part } = group[0]!;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(group.flatMap(({ corners }) => corners.flat()), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap(() => frame.normal)), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap((corner) => toFlat(frame, corner))), 2));
    geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(group.flatMap((surface) => surface.corners.flatMap((corner) => lightCoordinates(surface, layout, corner))), 2));
    const mesh = new THREE.Mesh(geometry, findMaterial(finish, room, part === 'outside'));
    mesh.name = finish;
    mesh.receiveShadow = true;
    return mesh;
  });
}

function shapeBox([wide, high, deep]: Vec3, edge?: number): THREE.BufferGeometry {
  if (edge === undefined) return new THREE.BoxGeometry(wide, high, deep).toNonIndexed();
  const { positions, normals, places, indices } = buildRoundBox('', [-wide / 2, -high / 2, -deep / 2], [wide / 2, high / 2, deep / 2], edge);
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, each] of [['position', positions, 3], ['normal', normals, 3], ['uv', places, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, each));
  return geometry.setIndex([...indices]).toNonIndexed();
}

function buildHalf(boxes: readonly Box[], { hinge, closed }: Swing, face: Surface, isFront: boolean, side: number, layout: LightLayout): THREE.BufferGeometry {
  const [positions, normals, places, lights]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (const { size, centre, edge } of boxes) {
    const box = shapeBox(size, edge).translate(centre[0], centre[1], centre[2] * side);
    const { position, normal, uv } = box.attributes as Record<'position' | 'normal' | 'uv', THREE.BufferAttribute>;
    for (let first = 0; first < position.count; first += 3) {
      const corners = [first, first + 1, first + 2];
      const deep = (corners.reduce((sum, corner) => sum + position.getZ(corner), 0) / 3) * side;
      if (deep < LEAF_THICKNESS / 2 !== isFront) continue;
      for (const corner of corners) {
        const [across, up] = [position.getX(corner), position.getY(corner)];
        positions.push(across, up, position.getZ(corner));
        normals.push(normal.getX(corner), normal.getY(corner), normal.getZ(corner));
        places.push(uv.getX(corner), uv.getY(corner));
        lights.push(...lightCoordinates(face, layout, [hinge[0] + closed[0] * across, up, hinge[1] + closed[1] * across]));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, each] of [['position', positions, 3], ['normal', normals, 3], ['uv', places, 2], ['uv1', lights, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, each));
  return geometry;
}

const sideOf = (swing: Swing): number => {
  const { along, deep } = turnLeaf(swing, 0);
  return Math.sign(deep[1] * along[0] - deep[0] * along[1]);
};

export function buildStop(swing: Swing, { back }: Leaf, layout: LightLayout, findMaterial: FindRoomMaterial): THREE.Mesh {
  const stop = new THREE.Mesh(buildHalf(buildDoorStop(swing), swing, back, false, sideOf(swing), layout), findMaterial('door', (swing.beyond ?? swing.room).id, !swing.beyond));
  stop.receiveShadow = true;
  stop.position.set(swing.hinge[0], 0, swing.hinge[1]);
  stop.rotation.y = Math.atan2(-swing.closed[1], swing.closed[0]);
  return stop;
}

export function buildDoor(swing: Swing, { front, back }: Leaf, layout: LightLayout, findMaterial: FindRoomMaterial): THREE.Group {
  const group = new THREE.Group();
  const side = sideOf(swing);
  for (const [finish, boxes] of Map.groupBy(buildDoorBoxes(swing), (box) => box.finish)) {
    for (const [face, room, isOutside] of [[front, swing.room, false], [back, swing.beyond ?? swing.room, !swing.beyond]] as const) {
      const mesh = new THREE.Mesh(buildHalf(boxes, swing, face, face === front, side, layout), findMaterial(finish, room.id, isOutside));
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(swing.width, swing.height - swing.gap, LEAF_THICKNESS).translate(0, (swing.height - swing.gap) / 2, 0), new THREE.MeshBasicNodeMaterial());
  blocker.position.set(swing.width / 2, swing.gap, (LEAF_THICKNESS / 2) * side);
  blocker.name = BLOCKER;
  blocker.castShadow = true;
  blocker.layers.set(SHADOW_LAYER);
  const gap = new THREE.Mesh(buildHalf(buildDoorGap(swing), swing, front, true, side, layout), new THREE.MeshBasicNodeMaterial({ color: GAP_COLOUR, side: THREE.DoubleSide }));
  gap.name = GAP;
  group.add(blocker, gap);
  group.position.set(swing.hinge[0], 0, swing.hinge[1]);
  turnDoor(group, swing, 0);
  return group;
}

export function turnDoor(door: THREE.Group, swing: Swing, turn: number): void {
  const { along } = turnLeaf(swing, turn);
  door.rotation.y = Math.atan2(-along[1], along[0]);
  door.getObjectByName(GAP)!.visible = turn === 0;
  const intoWall = turn === 0 ? INTO_WALL * 2 : 0;
  door.getObjectByName(BLOCKER)!.scale.set(1 + intoWall / swing.width, 1 + intoWall / (swing.height - swing.gap), 1);
}
