import { buildHome } from '../home-builder/build-home.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { createDrawing, type PictureSize, type View } from '../rendering/draw.ts';
import type { Home } from '../scene-contract/home.ts';

export interface Engine {
  draw(view: View): void;
  resize(size: PictureSize): void;
}

export function lookFrom(position: Vec3, target: Vec3): View {
  const [x, y, z] = [target[0] - position[0], target[1] - position[1], target[2] - position[2]];
  return { position, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export async function startEngine(canvas: HTMLCanvasElement | OffscreenCanvas, home: Home, size: PictureSize, first: View): Promise<Engine> {
  const drawing = await createDrawing(canvas, buildHome(home), size);
  await drawing.getReady(first);
  return { draw: drawing.draw, resize: drawing.resize };
}
