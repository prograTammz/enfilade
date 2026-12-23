import type { Intent } from '../controls/intent.ts';
import { buildHome } from '../home-builder/build-home.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { chooseStart, createWalker } from '../navigation/walker.ts';
import { buildSolids } from '../physics/solids.ts';
import { createWorld } from '../physics/world.ts';
import { createDrawing, type PictureSize, type View } from '../rendering/draw.ts';
import type { Home } from '../scene-contract/home.ts';

export interface Engine {
  walk(intent: Intent, seconds: number): void;
  draw(view: View): void;
  resize(size: PictureSize): void;
}

export function lookFrom(position: Vec3, target: Vec3): View {
  const [x, y, z] = [target[0] - position[0], target[1] - position[1], target[2] - position[2]];
  return { position, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export async function startEngine(canvas: HTMLCanvasElement | OffscreenCanvas, home: Home, size: PictureSize): Promise<Engine> {
  const building = buildHome(home);
  const [{ body }, drawing] = await Promise.all([createWorld(buildSolids(home, building.holes)), createDrawing(canvas, building, size)]);
  const walker = createWalker(body, chooseStart(home, building.holes));
  await drawing.getReady(walker.view);
  return {
    walk: (intent, seconds) => drawing.draw(walker.update(intent, seconds)),
    draw: drawing.draw,
    resize: drawing.resize,
  };
}
