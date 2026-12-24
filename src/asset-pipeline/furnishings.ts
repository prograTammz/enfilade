import type { Vec3 } from '../home-builder/surface.ts';
import type { FloorLamp, GlassTable, Mirror } from '../scene-contract/home.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { splitGlass, type MadePart } from './made-shape.ts';
import { buildFrame, buildLoft, buildRoundBox, buildSlab, buildTube, pointAt, ringAt, roundEdge, standUp, type Outline } from './rounded.ts';

const PANE = 0.012;
const BAR = 0.022;
const FOOT = { radius: 0.14, tall: 0.018 };
const POLE = 0.0095;
const CLOTH = 0.0015;
const BULB = 0.03;
const BANDS = 8;
const HOLDERS = [0, 120, 240];
const FINE = 16;

const disc = (radius: number): Outline => ({ width: radius * 2, depth: radius * 2, front: [radius, radius], back: [radius, radius] });

export function makeGlassTable({ width, depth, tall, material, frame }: GlassTable): readonly MadePart[] {
  const corner = Math.min(0.04, width / 4, depth / 4);
  const top: Outline = { width, depth, front: [corner, corner], back: [corner, corner] };
  const below = tall - PANE;
  const [x, z] = [width / 2 - corner - BAR, depth / 2 - corner - BAR];
  const rails: Outline = { width: 2 * (x + BAR), depth: 2 * (z + BAR), front: [0.002, 0.002], back: [0.002, 0.002] };
  return [
    ...splitGlass(buildSlab(material, top, below, tall, 0.002), 1),
    buildFrame(frame, rails, below - BAR, below - 0.0005, BAR, 0.0015, 4),
    ...[-1, 1].flatMap((sideX) =>
      [-1, 1].map((sideZ) => buildRoundBox(frame, [sideX * (x + BAR / 2) - BAR / 2, 0, sideZ * (z + BAR / 2) - BAR / 2], [sideX * (x + BAR / 2) + BAR / 2, below - BAR + 0.002, sideZ * (z + BAR / 2) + BAR / 2], 0.0015)),
    ),
  ];
}

export function makeFloorLamp({ tall, wide, material, shade }: FloorLamp): readonly MadePart[] {
  const radius = wide / 2;
  const high = Math.min(wide * 0.62, tall * 0.3);
  const [low, narrow] = [tall - high, radius * 0.78];
  const cone = (inset: number, share: number): Outline => disc(radius + (narrow - radius) * share - inset);
  const ring = low + high * 0.72;
  const reach = radius + (narrow - radius) * 0.72 - CLOTH;
  const bulb = ring - 2 * BULB;
  const edge = roundEdge(BULB, 8);
  const rising = Array.from({ length: BANDS + 1 }, (_, band) => band / BANDS);
  const sides = ([[0, rising], [CLOTH, rising.toReversed()]] as const).flatMap(([inset, shares]) => shares.flatMap((share, index) => Array.from({ length: index % BANDS === 0 ? 2 : 1 }, () => ringAt(cone(inset, share), low + high * share, FINE))));
  return [
    buildSlab(material, disc(FOOT.radius), 0, FOOT.tall, 0.004),
    buildTube(material, [[0, FOOT.tall - 0.001, 0], [0, ring + 0.004, 0]], POLE, [1, 0, 0]),
    ...HOLDERS.map((turn) => {
      const [x, z] = wayOf(turn);
      return buildTube(material, [[0, ring, 0], [x * reach, ring, z * reach]], 0.0025, [0, 1, 0], 8);
    }),
    { ...buildLoft(material, [pointAt([0, 0], bulb), ...edge.toReversed().map(([inset, drop]) => ringAt(disc(BULB - inset), bulb + drop)), ...edge.map(([inset, drop]) => ringAt(disc(BULB - inset), ring - drop)), pointAt([0, 0], ring)]), glow: 'bulb' },
    { ...buildLoft(shade, [...sides, sides[0]!]), glow: 'shade' },
  ];
}

export function makeMirror({ width, tall, material, frame }: Mirror): readonly MadePart[] {
  const [wide, thick] = [0.028, 0.026];
  const outline: Outline = { width, depth: tall, front: [0.003, 0.003], back: [0.003, 0.003] };
  const inside: Vec3 = [width / 2 - wide + 0.003, 0, tall / 2 - wide + 0.003];
  const glass = buildRoundBox(material, [-inside[0], -thick / 2, -inside[2]], [inside[0], thick / 2 - 0.007, inside[2]], 0.001);
  return [glass, buildFrame(frame, outline, -thick / 2, thick / 2, wide, 0.003, 4)].map((part) => standUp(part, tall / 2));
}
