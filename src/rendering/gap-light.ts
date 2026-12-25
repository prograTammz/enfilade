import type * as THREE from 'three/webgpu';
import { atan, float, Fn, If, normalWorldGeometry, positionWorld, vec2, vec3 } from 'three/tsl';
import { LEAF_THICKNESS, type Swing } from '../scene-contract/doors.ts';
import type { Point } from '../scene-contract/home.ts';

export interface Gap {
  readonly door: number;
  readonly room: string;
  readonly from: string;
  readonly start: Point;
  readonly along: Point;
  readonly away: Point;
  readonly width: number;
  readonly high: number;
}

const ON_FLOOR = 0.004;
const FACING_UP = 0.5;
const GLOW_DEPTH = 0.15;

export function findGaps(swings: readonly Swing[]): readonly Gap[] {
  return swings.flatMap(({ gap, room, beyond, hinge, closed, into, width }, door): readonly Gap[] => {
    if (gap === 0 || !beyond) return [];
    const shared = { door, along: closed, width, high: gap };
    const far: Point = [hinge[0] - into[0] * LEAF_THICKNESS, hinge[1] - into[1] * LEAF_THICKNESS];
    return [
      { ...shared, room: room.id, from: beyond.id, start: far, away: into },
      { ...shared, room: beyond.id, from: room.id, start: hinge, away: [-into[0], -into[1]] },
    ];
  });
}

export const averageGlow = ({ high }: Pick<Gap, 'high'>): number => (Math.sqrt(LEAF_THICKNESS * LEAF_THICKNESS + high * high) - LEAF_THICKNESS) / 2 / GLOW_DEPTH;

export function lightThroughGap({ start, along, away, width, high }: Gap, light: THREE.Node<'vec3'>): THREE.Node<'vec3'> {
  return Fn(() => {
    const sum = vec3(0).toVar();
    const from = positionWorld.xz.sub(vec2(...start));
    const distance = from.dot(vec2(...away));
    If(distance.greaterThan(0).and(positionWorld.y.lessThan(ON_FLOOR)).and(normalWorldGeometry.y.greaterThan(FACING_UP)), () => {
      const side = from.dot(vec2(...along));
      const spanTo = (end: number): THREE.Node<'float'> => {
        const slope = float(end).sub(side).div(distance.max(ON_FLOOR));
        return atan(slope).add(slope.div(slope.mul(slope).add(1)));
      };
      const height = high * high;
      const seen = spanTo(width).sub(spanTo(0)).mul(height).div(distance.mul(distance).add(height).mul(Math.PI * 4));
      sum.assign(light.mul(seen));
    });
    return sum;
  })();
}
