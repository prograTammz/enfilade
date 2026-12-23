import * as THREE from 'three/webgpu';
import type { Building } from '../home-builder/build-home.ts';
import { buildDoorBoxes } from '../home-builder/doors.ts';
import { buildShadowShape, type Block } from '../home-builder/shadow-shape.ts';
import { toFlat, type Vec3 } from '../home-builder/surface.ts';
import { LEAF_THICKNESS, turnLeaf, type Swing } from '../scene-contract/doors.ts';
import type { Home } from '../scene-contract/home.ts';
import { balanceBrightness } from './exposure.ts';
import { createMaterials, type FindMaterial } from './materials.ts';
import type { LoadFile } from './pictures.ts';
import { showSky } from './sky.ts';
import { createSun, SHADOW_LAYER } from './sun.ts';

export interface View {
  readonly position: Vec3;
  readonly yaw: number;
  readonly pitch: number;
}

export interface PictureSize {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

export interface Drawing {
  draw(view: View, doorTurns?: readonly number[]): void;
  aimAt(across: number, up: number): Vec3;
  resize(size: PictureSize): void;
  getReady(view: View): Promise<void>;
}

const FILL = [0xdfe8f2, 0xcbb79c, 1.2] as const;
const BLOCKER = 'shadow-of-door';
const INTO_WALL = 0.04;
const NARROWEST_VIEW = 50;
const USUAL_VIEW = 62;

function buildMeshes({ surfaces }: Building, findMaterial: FindMaterial): readonly THREE.Mesh[] {
  return [...Map.groupBy(surfaces, ({ finish }) => finish)].map(([finish, group]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(group.flatMap(({ corners }) => corners.flat()), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap(() => frame.normal)), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(group.flatMap(({ corners, frame }) => corners.flatMap((corner) => toFlat(frame, corner))), 2));
    const mesh = new THREE.Mesh(geometry, findMaterial(finish));
    mesh.name = finish;
    mesh.receiveShadow = true;
    return mesh;
  });
}

function buildDoor(swing: Swing, findMaterial: FindMaterial): THREE.Group {
  const group = new THREE.Group();
  const { along, deep } = turnLeaf(swing, 0);
  const side = Math.sign(deep[1] * along[0] - deep[0] * along[1]);
  for (const { finish, centre, size } of buildDoorBoxes(swing)) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), findMaterial(finish));
    mesh.receiveShadow = true;
    mesh.position.set(centre[0], centre[1], centre[2] * side);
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

function turnDoor(door: THREE.Group, swing: Swing, turn: number): void {
  const { along } = turnLeaf(swing, turn);
  door.rotation.y = Math.atan2(-along[1], along[0]);
  const intoWall = turn === 0 ? INTO_WALL * 2 : 0;
  door.getObjectByName(BLOCKER)!.scale.set(1 + intoWall / swing.width, 1 + intoWall / swing.height, 1);
}

function chooseViewAngle(shape: number): number {
  const across = 2 * Math.atan(Math.tan((USUAL_VIEW * Math.PI) / 360) * shape);
  const least = (NARROWEST_VIEW * Math.PI) / 180;
  return across >= least ? USUAL_VIEW : (2 * Math.atan(Math.tan(least / 2) / shape) * 180) / Math.PI;
}

export async function createDrawing(canvas: HTMLCanvasElement | OffscreenCanvas, home: Home, building: Building, blocks: readonly Block[], size: PictureSize, load: LoadFile): Promise<Drawing> {
  const renderer = new THREE.WebGPURenderer({ canvas: canvas as HTMLCanvasElement, antialias: true });
  await renderer.init();
  const { device } = renderer.backend as { device?: GPUDevice };
  if (!device) throw new Error('This browser has WebGPU, but it found no graphics chip it can use. Try another device, or another browser on this one.');

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  balanceBrightness(renderer);

  const scene = new THREE.Scene();
  const [findMaterial] = await Promise.all([createMaterials(home.materials, load), showSky(scene, home.sky, home.sun, load)]);
  const sun = createSun(home.sun, home.rooms, buildShadowShape(home, blocks));
  const doors = building.swings.map((swing) => buildDoor(swing, findMaterial));
  scene.add(new THREE.HemisphereLight(...FILL), ...sun.parts, ...buildMeshes(building, findMaterial), ...doors);
  let shownTurns = '';
  const turnDoors = (turns: readonly number[]): void => {
    const asked = turns.join();
    if (asked === shownTurns) return;
    shownTurns = asked;
    doors.forEach((door, index) => turnDoor(door, building.swings[index]!, turns[index] ?? 0));
    sun.refreshShadows();
  };

  const camera = new THREE.PerspectiveCamera(USUAL_VIEW, 1, 0.03, 100);
  camera.rotation.order = 'YXZ';

  const aim = ({ position, yaw, pitch }: View): void => {
    camera.position.set(...position);
    camera.rotation.set(pitch, yaw, 0);
  };
  const resize = ({ width, height, scale }: PictureSize): void => {
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = chooseViewAngle(camera.aspect);
    camera.updateProjectionMatrix();
  };
  resize(size);

  return {
    resize,
    aimAt(across, up) {
      const { x, y, z } = new THREE.Vector3(across, up, 0.5).unproject(camera).sub(camera.position).normalize();
      return [x, y, z];
    },
    draw(view, doorTurns = []) {
      aim(view);
      turnDoors(doorTurns);
      renderer.render(scene, camera);
    },
    async getReady(view) {
      aim(view);
      await renderer.compileAsync(scene, camera);
      renderer.render(scene, camera);
      await device.queue.onSubmittedWorkDone();
    },
  };
}
