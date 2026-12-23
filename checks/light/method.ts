import type * as THREE from 'three/webgpu';
import type { RoomScene } from '../room/scene.ts';

export interface Stage extends RoomScene {
  readonly renderer: THREE.WebGPURenderer;
  readonly camera: THREE.PerspectiveCamera;
}

/** One way of lighting the room. The page drives all of them the same way. */
export interface LightingMethod {
  /** Called right after furniture has moved. */
  moved(): void;
  /** Called every frame, before drawing. */
  update(): void;
  render(): void;
  /** True when nothing more will change until the next move. */
  readonly done: boolean;
}

/** Brightness and colour of the sky, the same for every method. */
export const SKY_COLOUR = 0xbfd9ee;
