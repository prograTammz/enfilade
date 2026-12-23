import type { Flat, Vec3 } from '../home-builder/surface.ts';
import type { Basin, Shower, ShowerScreen, Tap, Toilet } from '../scene-contract/home.ts';
import { buildBox, type MadePart } from './made-shape.ts';
import { bend, buildLoft, buildRoundBox, buildSlab, buildTube, pointAt, ringAt, roundEdge, shrink, smoothLine, type Outline, type Ring } from './rounded.ts';

const CERAMIC = { tall: 0.13, floor: 0.02, edge: 0.007, side: 0.05, ledge: 0.105, front: 0.04 };
const DRAIN = 0.021;
const GAP = 0.003;
const FRONT_THICK = 0.018;
const VALVE_COVER = 0.013;
const SIDEWAYS: Vec3 = [1, 0, 0];
const WALL_SHARE = 0.6;
const BOWL: readonly Flat[] = [[0.007, 0], [0.02, 0.003], [0.04, 0.0065], [0.058, 0.0115], [0.072, 0.0195], [0.084, 0.0315], [0.093, 0.0475], [0.0995, 0.0695], [0.1035, 0.1]];
const FINE = 16;
const PEDESTAL: readonly Flat[] = [[0.06, 0], [0.14, 0.02], [0.2, 0.09], [0.25, 0.24], [0.29, 0.46], [0.32, 0.68], [0.345, 0.86], [0.365, 0.96], [0.38, 1]];

const disc = (radius: number, x: number, z: number): Outline => ({ width: radius * 2, depth: radius * 2, front: [radius, radius], back: [radius, radius], at: [x, z] });

export function makeBasin({ width, depth, tall, material, cabinet, metal }: Basin): readonly MadePart[] {
  const bottom = tall - CERAMIC.tall;
  const outer: Outline = { width, depth, front: [0.035, 0.035], back: [0.008, 0.008] };
  const deep = depth - CERAMIC.ledge - CERAMIC.front;
  const middle = (CERAMIC.ledge - CERAMIC.front) / 2;
  const across = width - 2 * CERAMIC.side;
  const round = Math.min(0.11, deep / 2);
  const bowl: Outline = { width: across, depth: deep, front: [round, round], back: [round * 0.7, round * 0.7], at: [0, middle] };
  const edge = roundEdge(CERAMIC.edge);
  const floor = bottom + CERAMIC.floor;
  const fit = Math.min(1, (deep * WALL_SHARE) / 2 / BOWL.at(-1)![1]);
  const wall = smoothLine(BOWL, 2).slice(1).map(([drop, inset]) => [inset * fit, drop] as const);
  const last = wall.at(-1)!;
  const slope = (share: number): Ring => {
    const [from, to] = [ringAt(shrink(bowl, last[0]), 0), ringAt(disc(DRAIN, 0, middle), 0)];
    const height = tall - last[1] - (tall - last[1] - floor) * share;
    return from.map(([x, , z], index): Vec3 => [x + (to[index]![0] - x) * share, height, z + (to[index]![2] - z) * share]);
  };
  const rings: readonly Ring[] = [
    pointAt([0, 0], bottom),
    ringAt(shrink(outer, 0.004), bottom),
    ...roundEdge(0.004).toReversed().map(([inset, drop]) => ringAt(shrink(outer, inset), bottom + drop)),
    ...edge.map(([inset, drop]) => ringAt(shrink(outer, inset), tall - drop)),
    ...edge.toReversed().map(([inset, drop]) => ringAt(shrink(bowl, -inset), tall - drop)),
    ...wall.map(([inset, drop]) => ringAt(shrink(bowl, inset), tall - drop)),
    ...[0.25, 0.5, 0.75, 1, 1].map(slope),
    pointAt([0, middle], floor),
  ];
  const plug = buildSlab(metal, disc(DRAIN * 0.9, 0, middle), floor + 0.0005, floor + 0.006, 0.0025);
  if (bottom < 0.05) return [buildLoft(material, rings), plug];
  const [half, back, front] = [width / 2 - 0.004, -depth / 2, depth / 2 - 0.006];
  const count = bottom > 0.35 ? 2 : 1;
  const high = (bottom - GAP) / count;
  const fronts = Array.from({ length: count }, (_, index) => buildRoundBox(cabinet, [-half, index * high, front - FRONT_THICK], [half, (index + 1) * high - GAP, front], 0.0015));
  return [buildLoft(material, rings), plug, buildRoundBox(cabinet, [-half, 0, back], [half, bottom - 0.0005, front - FRONT_THICK - 0.002], 0.001), ...fronts];
}

export function makeTap({ tall, reach, material }: Tap): readonly MadePart[] {
  const [thick, spout] = [0.021, 0.0105];
  const body = tall * 0.78;
  const high = body - 0.03;
  const start = (thick - reach) / 2;
  const tip: Vec3 = [0, high - 0.022, start + reach - spout];
  const corner: Vec3 = [0, high, tip[2]];
  return [
    buildSlab(material, disc(thick + 0.005, 0, start), 0, 0.005, 0.0015),
    buildSlab(material, disc(thick, 0, start), 0.0045, body, 0.002),
    buildSlab(material, disc(thick, 0, start), body + 0.0015, tall - 0.012, 0.005),
    buildTube(material, [[0, high, start], ...bend([0, high, start], corner, tip, 0.018), tip], spout, SIDEWAYS),
    buildTube(material, [[0, tall - 0.022, start], [0, tall - 0.005, start + Math.min(reach * 0.55, 0.075)]], 0.005, SIDEWAYS, 12),
  ];
}

export function makeToilet({ width, depth, tall, material, metal }: Toilet): readonly MadePart[] {
  const [rim, tank] = [0.4, Math.min(depth * 0.27, 0.18)];
  const back = -depth / 2;
  const seat = (inset: number, from: number): Outline => {
    const [wide, deep] = [width - 2 * inset, depth - from - inset];
    return { width: wide, depth: deep, front: [wide / 2, Math.min(deep * 0.62, wide * 0.72)], back: [0.03, 0.03], at: [0, back + from + deep / 2] };
  };
  const foot = (share: number): Outline => {
    const [wide, deep] = [width * (0.62 + 0.36 * share), depth * (0.74 + 0.25 * share)];
    return { width: wide, depth: deep, front: [wide / 2, Math.min(deep * 0.5, wide * 0.7)], back: [0.02, 0.02], at: [0, back + deep / 2] };
  };
  const body: readonly Ring[] = [
    pointAt([0, 0], 0, FINE),
    ringAt(foot(0), 0, FINE),
    ringAt(foot(0), 0, FINE),
    ...smoothLine(PEDESTAL, 3).map(([height, share]) => ringAt(foot(share), height, FINE)),
    ...roundEdge(0.008).map(([inset, drop]) => ringAt(shrink(foot(1), inset), rim - drop, FINE)),
    ringAt(shrink(foot(1), 0.008), rim, FINE),
    pointAt([0, 0], rim, FINE),
  ];
  const hinge = tank + 0.02;
  const lid = seat(0, hinge);
  const cover = rim + 0.023;
  const wide = width * 0.98;
  const box: Outline = { width: wide, depth: tank, front: [0.035, 0.035], back: [0.006, 0.006], at: [0, back + tank / 2] };
  const cap: Outline = { ...box, width: wide + 0.008, depth: tank + 0.004, at: [0, back + tank / 2 + 0.002] };
  return [
    buildLoft(material, body),
    buildSlab(material, shrink(lid, 0.003), rim + 0.003, rim + 0.02, 0.006, FINE),
    buildSlab(material, lid, cover, cover + 0.02, 0.009, FINE),
    buildSlab(material, box, rim - 0.001, tall - 0.03, 0.002),
    buildSlab(material, cap, tall - 0.028, tall - 0.004, 0.007),
    buildSlab(metal, disc(0.021, 0, back + tank / 2), tall - 0.0045, tall, 0.0015),
  ];
}

export function makeShower({ tall, reach, material }: Shower): readonly MadePart[] {
  const [head, pipe, bar] = [Math.min(0.125, reach * 0.4), 0.011, 0.02];
  const back = -(reach + head) / 2;
  const out = back + 0.055;
  const top = tall - pipe;
  const middle: Vec3 = [0, top, back + reach];
  const corner: Vec3 = [0, top, out];
  const valve: Vec3 = [0, VALVE_COVER * 2.1, out];
  const stub = (x: number, y: number, radius: number): readonly MadePart[] => [
    buildTube(material, [[x, y, back], [x, y, back + 0.008]], radius * 2.1, SIDEWAYS),
    buildTube(material, [[x, y, back + 0.007], [x, y, out]], radius, SIDEWAYS),
  ];
  const upright: Vec3 = [0, 1, 0];
  return [
    buildTube(material, [[-0.14, valve[1], out], [0.14, valve[1], out]], bar, upright),
    ...[-1, 1].map((side) => buildTube(material, [[side * 0.143, valve[1], out], [side * 0.185, valve[1], out]], bar + 0.002, upright)),
    ...[-0.075, 0.075].flatMap((x) => stub(x, valve[1], VALVE_COVER)),
    ...stub(0, tall * 0.8, 0.008),
    buildTube(material, [valve, ...bend(valve, corner, middle, 0.06), [0, top, middle[2] - 0.05], ...bend(corner, middle, [0, 0, middle[2]], 0.03), [0, top - 0.045, middle[2]]], pipe, SIDEWAYS),
    buildSlab(material, disc(0.022, 0, middle[2]), top - 0.055, top - 0.04, 0.004),
    buildSlab(material, disc(head, 0, middle[2]), top - 0.064, top - 0.055, 0.003),
  ];
}

export function makeShowerScreen({ width, tall, material, metal }: ShowerScreen): readonly MadePart[] {
  const [left, right, half, rail, foot] = [-width / 2, width / 2, 0.004, 0.011, 0.012];
  const pane = buildBox(material, [left + 0.004, 0.004, -half], [right, tall, half]);
  const isRim = (corner: number): boolean => Math.abs(pane.normals[corner * 3 + 2]!) < 0.5;
  const side = (wanted: boolean): readonly number[] => pane.indices.filter((corner) => isRim(corner) === wanted);
  return [
    { ...pane, look: 'glass', indices: side(false) },
    { ...pane, indices: side(true) },
    buildRoundBox(metal, [left, 0, -rail], [left + 0.02, tall, rail], 0.0015),
    buildRoundBox(metal, [left + 0.02, 0, -rail], [right, foot, rail], 0.0015),
    { ...buildBox(material, [left, 0, -rail], [right, tall, rail]), look: 'hidden' },
  ];
}
