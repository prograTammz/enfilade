import type { PerspectiveCamera } from 'three/webgpu';
import { STILL, type Intent } from '../walk/person.ts';

/** A loop past the window, through the doorway, round the dark room and back, clear of the furniture. */
const STOPS = [
  [4.3, 1.0], [4.5, 2.0], [6.6, 2.0], [7.3, 3.2], [7.3, 0.8], [6, 2.0], [4.3, 2.0], [4.2, 0.9], [0.9, 0.9],
] as const;
const ARRIVED_METRES = 0.3;
const TURN_PER_SECOND = 1.8;

export const START = { x: 0.9, z: 0.9, facing: -Math.PI / 2 };

/** Walks the loop by itself, so every run on every phone does the same work. */
export function createTour(camera: PerspectiveCamera): (seconds: number) => Intent {
  let next = 0;
  return (seconds) => {
    const { x, z } = camera.position;
    if (Math.hypot(STOPS[next]![0] - x, STOPS[next]![1] - z) < ARRIVED_METRES) next = (next + 1) % STOPS.length;
    const [toX, toZ] = STOPS[next]!;
    const wanted = Math.atan2(x - toX, z - toZ);
    const off = Math.atan2(Math.sin(wanted - camera.rotation.y), Math.cos(wanted - camera.rotation.y));
    const most = TURN_PER_SECOND * seconds;
    // Slow down for sharp turns, the way people do.
    return { ...STILL, turn: Math.min(Math.max(off, -most), most), forward: Math.max(Math.cos(off), 0) };
  };
}
