import type { Intent } from '../controls/intent.ts';
import { buildHome } from '../home-builder/build-home.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { findDoorAhead } from '../navigation/door-ahead.ts';
import { chooseStart, createWalker } from '../navigation/walker.ts';
import { buildSolids } from '../physics/solids.ts';
import { createWorld } from '../physics/world.ts';
import { createDrawing, type PictureSize, type View } from '../rendering/draw.ts';
import { loadLight } from '../rendering/light.ts';
import type { LoadFile } from '../rendering/pictures.ts';
import type { Home } from '../scene-contract/home.ts';
import { createLoading, type Tell } from './loading.ts';

export interface DoorAhead {
  readonly id: string;
  readonly isOpen: boolean;
}

export interface Engine {
  walk(intent: Intent, seconds: number): void;
  draw(view: View): void;
  readonly doorAhead: DoorAhead | null;
  useDoorAhead(): void;
  useDoorAt(across: number, up: number): void;
  resize(size: PictureSize): void;
}

const FARTHEST_TAP = 4;

export function lookFrom(position: Vec3, target: Vec3): View {
  const [x, y, z] = [target[0] - position[0], target[1] - position[1], target[2] - position[2]];
  return { position, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export async function startEngine(canvas: HTMLCanvasElement | OffscreenCanvas, home: Home, size: PictureSize, load: LoadFile, tell: Tell = () => {}): Promise<Engine> {
  const loading = createLoading({ building: 1, physics: 2, drawing: 3, picture: 4 }, tell);
  const building = await loading.run('building', () => buildHome(home));
  const solids = buildSolids(home, building.holes);
  const [world, drawing] = await Promise.all([
    loading.run('physics', () => createWorld(solids, building.swings)),
    loading.run('drawing', () => loadLight(home, load).then((light) => createDrawing(canvas, home, building, solids, size, load, light))),
  ]);
  const walker = createWalker(world, chooseStart(home, building.holes));
  await loading.run('picture', () => drawing.getReady(walker.view));
  return {
    walk: (intent, seconds) => drawing.draw(walker.update(intent, seconds), walker.doorTurns, seconds),
    get doorAhead() {
      const door = findDoorAhead(world, walker.view);
      return door && { id: door.swing.id, isOpen: door.isOpening };
    },
    useDoorAhead: () => findDoorAhead(world, walker.view)?.use(),
    useDoorAt(across, up) {
      const hit = world.findHit(walker.view.position, drawing.aimAt(across, up), FARTHEST_TAP);
      world.doors.find(({ swing }) => swing.id === hit?.id)?.use();
    },
    draw: (view) => drawing.draw(view),
    resize: drawing.resize,
  };
}
