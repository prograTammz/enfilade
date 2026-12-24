import type { Vec3 } from '../home-builder/surface.ts';
import type { Colour } from './eye.ts';

export type Shift = readonly [across: number, down: number];

export interface Scene {
  readonly view: { readonly position: Vec3; readonly yaw: number; readonly pitch: number };
  readonly doorTurns: readonly number[];
  readonly gain: Colour;
  readonly shares?: readonly number[];
}

export type Step = { readonly kind: 'move' } | { readonly kind: 'sharpen'; readonly shift: Shift; readonly share: number } | { readonly kind: 'brighten' } | { readonly kind: 'rest' };

export interface Still {
  next(scene: Scene): Step;
  restart(): void;
}

const PAIRS = 7;
const STILL_ENOUGH = 1e-5;
const SAME_BRIGHTNESS = 0.002;

function spreadEvenly(index: number, base: number): number {
  let [rest, part, sum] = [index, 1 / base, 0];
  for (; rest > 0; rest = Math.floor(rest / base), part /= base) sum += (rest % base) * part;
  return sum;
}

export const SHIFTS: readonly Shift[] = [
  [0, 0],
  ...Array.from({ length: PAIRS }, (_, index): Shift => [spreadEvenly(index + 1, 2) - 0.5, spreadEvenly(index + 1, 3) / 2]).flatMap(([across, down]): Shift[] => [[across, down], [-across, -down]]),
];

const isSame = (a: readonly number[], b: readonly number[], room: number): boolean => a.length === b.length && a.every((part, index) => Math.abs(part - b[index]!) <= room);
const placeOf = ({ view: { position, yaw, pitch }, doorTurns, shares = [] }: Scene): readonly number[] => [...position, yaw, pitch, ...doorTurns, ...shares];

export function createStill(): Still {
  let place: readonly number[] = [];
  let gain: Colour = [0, 0, 0];
  let drawn = 0;
  return {
    restart: () => void (place = []),
    next(scene) {
      const wanted = placeOf(scene);
      if (!isSame(place, wanted, STILL_ENOUGH)) {
        [place, drawn] = [wanted, 0];
        return { kind: 'move' };
      }
      const shift = SHIFTS[drawn];
      if (!shift && isSame(gain, scene.gain, SAME_BRIGHTNESS * Math.max(...gain))) return { kind: 'rest' };
      gain = scene.gain;
      if (!shift) return { kind: 'brighten' };
      drawn += 1;
      return { kind: 'sharpen', shift, share: 1 / drawn };
    },
  };
}
