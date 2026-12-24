import type { Flat, Vec3 } from '../home-builder/surface.ts';
import type { FrontStyle } from '../scene-contract/home.ts';
import type { MadePart } from './made-shape.ts';
import { buildPlank, tilt } from './plank.ts';

export const FRONT_THICK = 0.022;
export const FRONT_GAP = 0.0016;
export const HANDLE_REACH = 0.035;

const ROUND = 0.0018;
const FRAME = { usual: 0.062, narrow: 0.055, low: 0.046 };
const [NARROW, LOW] = [0.42, 0.24];
const RECESS = 0.011;
const BEHIND = 0.002;
const SLAT = { apart: 0.0245, wide: 0.0264, thick: 0.006, lean: 54, behind: 0.0112 };
const BAR = { thick: 0.01, off: 0.03, post: 0.0084, from: 0.016, tall: 0.17, longest: 0.26 };

export interface Front {
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
  readonly face: number;
}

export const frameOf = ({ left, right, low, high }: Front): number => (high - low < LOW ? FRAME.low : right - left < NARROW ? FRAME.narrow : FRAME.usual);

export function buildFront(style: FrontStyle, material: string, front: Front, place: () => Flat, panel = material): readonly MadePart[] {
  const [left, right, low, high] = [front.left + FRONT_GAP, front.right - FRONT_GAP, front.low + FRONT_GAP, front.high - FRONT_GAP];
  const [back, face] = [front.face - FRONT_THICK, front.face];
  if (style === 'flat') return [buildPlank(material, [left, low, back], [right, high, face], ROUND, 1, place())];
  const wide = frameOf(front);
  const [innerLeft, innerRight, innerLow, innerHigh] = [left + wide, right - wide, low + wide, high - wide];
  const frame = [
    buildPlank(material, [left, low, back], [innerLeft, high, face], ROUND, 1, place()),
    buildPlank(material, [innerRight, low, back], [right, high, face], ROUND, 1, place()),
    buildPlank(material, [innerLeft - ROUND, low, back], [innerRight + ROUND, innerLow, face - 0.0002], ROUND, 0, place()),
    buildPlank(material, [innerLeft - ROUND, innerHigh, back], [innerRight + ROUND, high, face - 0.0002], ROUND, 0, place()),
  ];
  if (style === 'framed') return [...frame, buildPlank(panel, [innerLeft, innerLow, back + BEHIND], [innerRight, innerHigh, face - RECESS], 0, 1, place())];
  const count = Math.max(Math.floor((innerHigh - innerLow) / SLAT.apart), 1);
  const slats = Array.from({ length: count }, (_, index) => {
    const middle: Vec3 = [0, innerLow + ((index + 0.5) * (innerHigh - innerLow)) / count, face - SLAT.behind];
    const plank = buildPlank(material, [innerLeft - ROUND, middle[1] - SLAT.thick / 2, middle[2] - SLAT.wide / 2], [innerRight + ROUND, middle[1] + SLAT.thick / 2, middle[2] + SLAT.wide / 2], 0.001, 0, place());
    return tilt(plank, SLAT.lean, middle);
  });
  return [...frame, ...slats];
}

export function buildHandle(material: string, [x, y, face]: Vec3, way: 'up' | 'across', room: number): readonly MadePart[] {
  const half = Math.min(way === 'up' ? BAR.tall : BAR.longest, room) / 2;
  const thick = BAR.thick / 2;
  const [deep, post] = [face + BAR.off, BAR.post / 2];
  const along = way === 'up' ? 1 : 0;
  const at = (offset: number, across: number, depth: number): Vec3 => (along === 1 ? [x + across, y + offset, depth] : [x + offset, y + across, depth]);
  return [
    buildPlank(material, at(-half, -thick, deep - thick), at(half, thick, deep + thick), 0.0016, along),
    ...[-1, 1].map((side) => {
      const middle = side * (half - BAR.from);
      return buildPlank(material, at(middle - post, -post, face - 0.001), at(middle + post, post, deep), 0, 2);
    }),
  ];
}
