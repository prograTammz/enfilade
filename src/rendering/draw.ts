import * as THREE from 'three/webgpu';
import type { Building } from '../home-builder/build-home.ts';
import { facesOf, layOutLight, LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { buildShadowShape, type Block } from '../home-builder/shadow-shape.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Home } from '../scene-contract/home.ts';
import { balanceBrightness } from './exposure.ts';
import { averageLight, createEye } from './eye.ts';
import { buildFurniture, type Furniture } from './furniture.ts';
import { createLightMap, type SavedLight } from './light.ts';
import { createMaterials } from './materials.ts';
import { buildDoor, buildMeshes, turnDoor } from './meshes.ts';
import type { LoadFile } from './pictures.ts';
import { createProbeLight } from './probe-light.ts';
import { layOutProbes } from './probes.ts';
import { showSky } from './sky.ts';
import { createSun } from './sun.ts';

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
  draw(view: View, doorTurns?: readonly number[], seconds?: number): void;
  aimAt(across: number, up: number): Vec3;
  resize(size: PictureSize): void;
  getReady(view: View): Promise<void>;
}

const FILL = [0xdfe8f2, 0xcbb79c, 1.2] as const;
const NARROWEST_VIEW = 50;
const USUAL_VIEW = 62;

function chooseViewAngle(shape: number): number {
  const across = 2 * Math.atan(Math.tan((USUAL_VIEW * Math.PI) / 360) * shape);
  const least = (NARROWEST_VIEW * Math.PI) / 180;
  return across >= least ? USUAL_VIEW : (2 * Math.atan(Math.tan(least / 2) / shape) * 180) / Math.PI;
}

export interface Shown {
  readonly home: Home;
  readonly building: Building;
  readonly blocks: readonly Block[];
  readonly furniture: Furniture;
  readonly light: SavedLight | null;
}

export async function createDrawing(canvas: HTMLCanvasElement | OffscreenCanvas, { home, building, blocks, furniture, light }: Shown, size: PictureSize, load: LoadFile): Promise<Drawing> {
  const renderer = new THREE.WebGPURenderer({ canvas: canvas as HTMLCanvasElement, antialias: true });
  await renderer.init();
  const { device } = renderer.backend as { device?: GPUDevice };
  if (!device) throw new Error('This browser has WebGPU, but it found no graphics chip it can use. Try another device, or another browser on this one.');

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const setGain = balanceBrightness(renderer);

  const scene = new THREE.Scene();
  const [findMaterial] = await Promise.all([createMaterials(home.materials, load, light && createLightMap(light.surfaces)), showSky(scene, home.sky, home.sun, load)]);
  const sun = createSun(home.sun, home.rooms, buildShadowShape(home, blocks));
  const layout = layOutLight(facesOf(building), LIGHT_SIZE);
  const eye = createEye(home.rooms, new Map(light ? home.rooms.map(({ id }) => [id, averageLight(id, building.surfaces, layout, light.surfaces)]) : []));
  const probeLight = light && createProbeLight(layOutProbes(home.rooms), light.probes);
  const doors = building.swings.map((swing, index) => buildDoor(swing, building.leaves[index]!, layout, findMaterial));
  if (!light) scene.add(new THREE.HemisphereLight(...FILL));
  scene.add(...sun.parts, ...buildMeshes(building.surfaces, layout, findMaterial), ...doors, ...(await buildFurniture(furniture, probeLight, home.sun, findMaterial)));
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
    draw(view, doorTurns = [], seconds = Infinity) {
      aim(view);
      setGain(eye.adapt(view.position, seconds));
      turnDoors(doorTurns);
      renderer.render(scene, camera);
    },
    async getReady(view) {
      aim(view);
      setGain(eye.adapt(view.position, Infinity));
      await renderer.compileAsync(scene, camera);
      renderer.render(scene, camera);
      await device.queue.onSubmittedWorkDone();
    },
  };
}
