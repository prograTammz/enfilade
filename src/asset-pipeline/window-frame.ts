import type { Hole } from '../home-builder/openings.ts';
import type { Flat, Frame, Rectangle, Vec3 } from '../home-builder/surface.ts';
import { GLASS } from '../scene-contract/home.ts';
import { minus } from '../scene-contract/plan.ts';
import { frameOf } from '../scene-contract/trim.ts';
import type { MadePart } from './made-shape.ts';
import { buildRoundBox } from './rounded.ts';
import { softenLine, standIn, sweep, type ProfilePoint, type Stop } from './sweep.ts';
import { lengthOf } from '../scene-contract/length.ts';

const FRAME = { wide: 0.045, deep: 0.07 };
const SASH = { wide: 0.055, deep: 0.06, proud: 0.012 };
const FROM_OUTSIDE = 0.06;
const GAP = 0.0015;
const EDGE = 0.003;
const SILL = { thick: 0.022, over: 0.025, from: 0.1 };
const HANDLE = { wide: 0.028, tall: 0.07, thick: 0.01, neck: 0.03, lever: 0.115, slim: 0.016, above: 1.1, edge: 0.004 };

const ringProfile = (wide: number, back: number, front: number): readonly ProfilePoint[] => softenLine([[0, back], [wide, back], [wide, front], [0, front]], EDGE);

function ringAround({ left, right, low, high }: Rectangle): readonly Stop[] {
  return ([[left, low, 1, 1], [right, low, -1, 1], [right, high, -1, -1], [left, high, 1, -1]] as const).map(([x, y, sideX, sideY]) => ({ at: [x, y, 0], side: [sideX, sideY, 0], out: [0, 0, 1] }));
}

function buildPane({ left, right, low, high }: Rectangle, depth: number): MadePart {
  const corners: readonly Flat[] = [[left, low], [right, low], [right, high], [left, high]];
  return { material: GLASS, look: 'glass', positions: corners.flatMap(([x, y]) => [x, y, depth]), normals: corners.flatMap(() => [0, 0, 1]), places: corners.flat(), indices: [0, 1, 2, 0, 2, 3] };
}

function buildHandle(across: number, up: number, depth: number): readonly MadePart[] {
  const box = (low: Vec3, high: Vec3): MadePart => buildRoundBox('metal', low, high, HANDLE.edge);
  const { wide, tall, thick, neck, lever, slim } = HANDLE;
  return [
    box([across - wide / 2, up - tall / 2, depth], [across + wide / 2, up + tall / 2, depth + thick]),
    box([across - slim / 2, up - slim / 2, depth + thick - HANDLE.edge], [across + slim / 2, up + slim / 2, depth + neck + slim / 2]),
    box([across - slim / 2, up - lever, depth + neck], [across + slim / 2, up + slim / 2, depth + neck + slim]),
  ];
}

export function buildWindowFrame({ opening, near, far, low, high, beyond }: Hole): readonly MadePart[] {
  const chosen = frameOf(opening);
  if (!chosen) return [];
  const { material, panes } = chosen;
  const [way, inward] = [minus(near[1], near[0]), minus(near[0], far[0])];
  const [wide, deep] = [lengthOf(...way), lengthOf(...inward)];
  const wall: Frame = { origin: [near[0][0], low, near[0][1]], across: [way[0] / wide, 0, way[1] / wide], up: [0, 1, 0], normal: [inward[0] / deep, 0, inward[1] / deep] };
  const tall = high - low;
  const back = beyond ? -(deep + FRAME.deep) / 2 : -deep + Math.min(FROM_OUTSIDE, Math.max(deep - FRAME.deep, 0) / 2);
  const front = back + FRAME.deep;
  const sashWide = (wide - FRAME.wide * 2) / panes;
  const [sashBack, sashFront] = [front - SASH.deep + SASH.proud, front + SASH.proud];
  const sashes = Array.from({ length: panes }, (_, index): Rectangle => ({ left: FRAME.wide + index * sashWide + GAP, right: FRAME.wide + (index + 1) * sashWide - GAP, low: FRAME.wide + GAP, high: tall - FRAME.wide - GAP }));
  const inside = ({ left, right, low: from, high: to }: Rectangle): Rectangle => ({ left: left + SASH.wide, right: right - SASH.wide, low: from + SASH.wide, high: to - SASH.wide });
  const handleUp = Math.min(Math.max(HANDLE.above - low, tall / 4), tall / 2);
  const parts = [
    sweep(material, ringAround({ left: 0, right: wide, low: 0, high: tall }), ringProfile(FRAME.wide, back, front), true),
    ...sashes.flatMap((sash, index) => [
      sweep(material, ringAround(sash), ringProfile(SASH.wide, sashBack, sashFront), true),
      buildPane(inside(sash), (sashBack + sashFront) / 2),
      ...buildHandle(index % 2 === 0 ? sash.right - SASH.wide / 2 : sash.left + SASH.wide / 2, handleUp, sashFront),
    ]),
    ...(low >= SILL.from && !beyond ? [buildRoundBox(material, [0, 0, front - EDGE], [wide, SILL.thick, SILL.over], EDGE)] : []),
  ];
  return parts.map((part) => standIn(part, wall));
}
