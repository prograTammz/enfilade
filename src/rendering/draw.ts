import * as THREE from 'three/webgpu';
import type { Building } from '../home-builder/build-home.ts';
import { facesOf, layOutLight, LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { buildShadowShape, type Block } from '../home-builder/shadow-shape.ts';
import { buildWallSheets } from '../home-builder/wall-sheets.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Home } from '../scene-contract/home.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
import { createClock } from './times.ts';
import { isInside } from '../scene-contract/plan.ts';
import { createContactShading } from './contact-shading.ts';
import { balanceBrightness } from './exposure.ts';
import { brightnessOf, createEye, type Colour } from './eye.ts';
import { createGlares, ONLY_FOR_THE_EYE } from './glare.ts';
import { knowColours } from './glow-meshes.ts';
import { buildFurniture, moveMesh } from './furniture.ts';
import { placeJoints } from '../home-builder/joints.ts';
import type { Furniture } from './pieces.ts';
import type { SavedLight } from './light.ts';
import { createMaterials } from './materials.ts';
import { buildDoor, buildMeshes, buildStop, turnDoor } from './meshes.ts';
import { createMirrors } from './mirrors.ts';
import type { LoadFile } from './pictures.ts';
import { createReflections } from './reflections.ts';
import { createRoomLight } from './room-light.ts';
import { createSwitches } from './switches.ts';
import { buildFreeLamps, type Shining } from './lamp-shine.ts';
import { placeLamps } from '../home-builder/lamps.ts';
import { createSharpener } from './sharpen.ts';
import { showSky } from './sky.ts';
import { createStill } from './still.ts';
import { createSun } from './sun.ts';
import { chooseViewpoint } from './viewpoints.ts';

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
  draw(view: View, doorTurns?: readonly number[], seconds?: number, shares?: readonly number[]): boolean;
  aimAt(across: number, up: number): Vec3;
  resize(size: PictureSize): void;
  turnSwitches(on: ReadonlySet<string>): void;
  turnTo(time: string, on: ReadonlySet<string>): void;
  getReady(view: View): Promise<void>;
}

const WHITE: Colour = [1, 1, 1];
const NARROWEST_VIEW = 50;
const USUAL_VIEW = 62;

function chooseViewAngle(shape: number): number {
  const across = 2 * Math.atan(Math.tan((USUAL_VIEW * Math.PI) / 360) * shape);
  const least = (NARROWEST_VIEW * Math.PI) / 180;
  return across >= least ? USUAL_VIEW : (2 * Math.atan(Math.tan(least / 2) / shape) * 180) / Math.PI;
}

export interface Shown {
  readonly home: Home;
  readonly times: readonly Daytime[];
  readonly time: Daytime;
  readonly building: Building;
  readonly blocks: readonly Block[];
  readonly furniture: Furniture;
  readonly light: SavedLight | null;
  readonly hasContactShading?: boolean;
}

export async function createDrawing(canvas: HTMLCanvasElement | OffscreenCanvas, { home, times, time, building, blocks, furniture, light, hasContactShading = true }: Shown, size: PictureSize, load: LoadFile): Promise<Drawing> {
  const renderer = new THREE.WebGPURenderer({ canvas: canvas as HTMLCanvasElement, antialias: true });
  await renderer.init();
  const { device } = renderer.backend as { device?: GPUDevice };
  if (!device) throw new Error('This browser has WebGPU, but it found no graphics chip it can use. Try another device, or another browser on this one.');

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const setGain = balanceBrightness(renderer);

  const scene = new THREE.Scene();
  const clock = createClock(times, time.id);
  const [findMaterial] = await Promise.all([createMaterials(home.materials, load), showSky(scene, clock.hours, load)]);
  const sun = createSun(clock.hours, home.rooms, [...buildShadowShape(home, blocks), ...buildWallSheets(home)]);
  const layout = layOutLight(facesOf(building), LIGHT_SIZE);
  const switches = createSwitches(home, time.on);
  const lamps = switches.groups.flatMap(({ group, strength }) => placeLamps(group.lamps, furniture.placed, furniture.made).map((lamp): Shining => ({ lamp, strength })));
  const roomLight = createRoomLight(home, building, layout, light, switches, clock.hours);
  const eye = createEye(home.rooms, roomLight.lookIn);
  const reflections = createReflections(home.rooms, (room) => chooseViewpoint(room, furniture.placed), (room) => brightnessOf(roomLight.lookIn(room)?.average ?? WHITE));
  const shiny = new Map<string, THREE.MeshStandardNodeMaterial>();
  const findRoomMaterial = (id: string, room: string, isOutside: boolean): THREE.Material => {
    const key = `${id} ${room} ${isOutside}`;
    const plain = findMaterial(id);
    if (!shiny.has(key)) shiny.set(key, Object.assign(plain.clone(), { envNode: reflections.in(room), lightMapNode: isOutside ? roomLight.outside : roomLight.onSurfaces(room, plain.normalNode !== null) }));
    return shiny.get(key)!;
  };
  const doors = building.swings.map((swing, index) => buildDoor(swing, building.leaves[index]!, layout, findRoomMaterial));
  const stops = building.swings.map((swing, index) => buildStop(swing, building.leaves[index]!, layout, findRoomMaterial));
  const mirrors = createMirrors(renderer, scene, home.rooms, building);
  const { meshes: pieces, moving } = await buildFurniture(furniture, roomLight, sun, reflections, mirrors, findMaterial, lamps);
  scene.add(...buildFreeLamps(lamps, roomLight, reflections), ...sun.parts, ...buildMeshes(building.surfaces, layout, findRoomMaterial), ...doors, ...stops, ...pieces);
  let shownTurns = '';
  const turnDoors = (turns: readonly number[]): void => {
    const asked = turns.join();
    if (asked === shownTurns) return;
    shownTurns = asked;
    doors.forEach((door, index) => turnDoor(door, building.swings[index]!, turns[index] ?? 0));
    roomLight.turnDoors(turns);
    sun.refreshShadows();
  };

  const joints = placeJoints(furniture.placed, furniture.made);
  let shownShares: readonly number[] = [];
  const curtains = joints.flatMap(({ joint: { stretch } }, index) => (stretch ? [index] : []));
  let reflected = '';
  const moveParts = (shares: readonly number[]): void => {
    if (shares.length === shownShares.length && shares.every((share, index) => share === shownShares[index])) return;
    const shareOf = (id: string): number => shares[joints.findIndex(({ joint }) => joint.id === id)] ?? 0;
    for (const one of moving) moveMesh(one, shareOf(one.joint.id));
    roomLight.pullCurtains(shareOf);
    shownShares = shares;
    sun.refreshShadows();
    const pulled = curtains.map((index) => shares[index] ?? 0);
    if (pulled.join() === reflected || pulled.some((share) => share > 0 && share < 1)) return;
    if (reflected || pulled.some((share) => share > 0)) refreshReflections();
    reflected = pulled.join();
  };

  const camera = new THREE.PerspectiveCamera(USUAL_VIEW, 1, 0.03, 100);
  camera.rotation.order = 'YXZ';
  const shading = createContactShading(renderer, scene, camera, pieces);
  const chosen = hasContactShading ? 1 : 0;
  const glares = createGlares(hasContactShading ? lamps : [], knowColours(home), shading.distances);
  if (glares.parts.length > 0) scene.add(...glares.parts);
  camera.layers.enable(ONLY_FOR_THE_EYE);

  const aim = ({ position, yaw, pitch }: View): void => {
    camera.position.set(...position);
    glares.seeFrom(position);
    camera.rotation.set(pitch, yaw, 0);
  };
  const drawUnshaded = (draw: () => void): void => {
    shading.strength.value = 0;
    draw();
    shading.strength.value = chosen;
  };
  const drawScene = (doorTurns: readonly number[]): void => {
    camera.updateMatrixWorld();
    drawUnshaded(() => mirrors.draw(camera, doorTurns));
    shading.prepare();
    renderer.render(scene, camera);
  };
  const drawEverything = (draw: () => void): void => {
    const parts: THREE.Object3D[] = [];
    scene.traverse((part) => void (part.frustumCulled && parts.push(part)));
    for (const part of parts) part.frustumCulled = false;
    draw();
    for (const part of parts) part.frustumCulled = true;
  };
  const [still, sharpener] = [createStill(), createSharpener(renderer, camera)];
  const resize = ({ width, height, scale }: PictureSize): void => {
    still.restart();
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = chooseViewAngle(camera.aspect);
    camera.updateProjectionMatrix();
  };
  resize(size);
  const refreshReflections = (): void => {
    const { x, z } = camera.position;
    reflections.refresh(home.rooms.find(({ outline }) => isInside([x, z], outline))?.id);
  };
  let isRenewing = false;
  const passTime = (seconds: number): void => {
    if (!clock.pass(seconds)) return;
    switches.fade(clock.gone);
    roomLight.followTime();
    sun.followTime();
    reflections.followLight();
    still.restart();
    if (!isRenewing || clock.gone === 1) refreshReflections();
  };
  const renewReflections = (): void => {
    drawUnshaded(() => (isRenewing = reflections.work(renderer, scene)));
    if (isRenewing) still.restart();
  };

  return {
    resize,
    turnSwitches(on) {
      switches.turn(on);
      refreshReflections();
      still.restart();
    },
    turnTo(id, on) {
      clock.turnTo(id);
      switches.turn(on, true);
    },
    aimAt(across, up) {
      const { x, y, z } = new THREE.Vector3(across, up, 0.5).unproject(camera).sub(camera.position).normalize();
      return [x, y, z];
    },
    draw(view, doorTurns = [], seconds = Infinity, shares = []) {
      passTime(seconds);
      renewReflections();
      const gain = eye.adapt(view, seconds);
      const step = still.next({ view, doorTurns, gain, shares });
      if (step.kind === 'rest') return false;
      aim(view);
      setGain(gain);
      turnDoors(doorTurns);
      moveParts(shares);
      if (step.kind === 'move') drawScene(doorTurns);
      if (step.kind === 'sharpen') sharpener.add(step.shift, step.share, gain, () => drawScene(doorTurns));
      if (step.kind !== 'move') sharpener.show();
      return true;
    },
    async getReady(view) {
      aim(view);
      const gain = eye.adapt(view, Infinity);
      setGain(gain);
      await renderer.compileAsync(scene, camera);
      drawUnshaded(() => reflections.capture(renderer, scene));
      drawEverything(() => {
        drawUnshaded(() => mirrors.getReady(camera, () => renderer.render(scene, camera)));
        sharpener.add([0, 0], 1, gain, () => drawScene([]));
        sharpener.show();
      });
      await device.queue.onSubmittedWorkDone();
    },
  };
}
