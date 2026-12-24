import type { Flat, Frame, Vec3 } from '../home-builder/surface.ts';
import { cross3, dot3, minus3 } from '../home-builder/surface.ts';
import type { MadePart } from './made-shape.ts';
import { lengthOf } from '../scene-contract/length.ts';

export interface ProfilePoint {
  readonly at: Flat;
  readonly normal: Flat;
}

export interface Stop {
  readonly at: Vec3;
  readonly side: Vec3;
  readonly out: Vec3;
}

const ROUND_STEPS = 3;
const SAME = 1e-7;

const unit = (way: Vec3): Vec3 => {
  const length = lengthOf(...way) || 1;
  return [way[0] / length, way[1] / length, way[2] / length];
};

export function softenLine(points: readonly Flat[], radius: number, steps = ROUND_STEPS): readonly ProfilePoint[] {
  const ways = points.slice(1).map(([x, y], index): Flat => {
    const [fromX, fromY] = points[index]!;
    const length = lengthOf(x - fromX, y - fromY);
    return [(x - fromX) / length, (y - fromY) / length];
  });
  const normals = ways.map(([x, y]): Flat => [y, -x]);
  return points.flatMap((corner, index): readonly ProfilePoint[] => {
    if (index === 0 || index === points.length - 1) return [{ at: corner, normal: normals[Math.max(index - 1, 0)]! }];
    const [before, after, way] = [normals[index - 1]!, normals[index]!, ways[index - 1]!];
    const alike = Math.min(Math.max(before[0] * after[0] + before[1] * after[1], -1), 1);
    const reach = radius * Math.sqrt((1 - alike) / (1 + alike));
    const middle: Flat = [corner[0] - way[0] * reach - before[0] * radius, corner[1] - way[1] * reach - before[1] * radius];
    return Array.from({ length: steps + 1 }, (_, step): ProfilePoint => {
      const share = step / steps;
      const between: Flat = [before[0] + (after[0] - before[0]) * share, before[1] + (after[1] - before[1]) * share];
      const length = lengthOf(...between);
      const blend: Flat = [between[0] / length, between[1] / length];
      return { at: [middle[0] + blend[0] * radius, middle[1] + blend[1] * radius], normal: blend };
    });
  });
}

export function sweep(material: string, stops: readonly Stop[], profile: readonly ProfilePoint[], isClosed = false): MadePart {
  const [positions, normals, places, indices]: [number[], number[], number[], number[]] = [[], [], [], []];
  const pointOf = ({ at, side, out }: Stop, [across, away]: Flat): Vec3 => [0, 1, 2].map((axis) => at[axis]! + side[axis]! * across + out[axis]! * away) as unknown as Vec3;
  const add = (point: Vec3, normal: Vec3, place: Flat): number => {
    positions.push(...point);
    normals.push(...normal);
    places.push(...place);
    return positions.length / 3 - 1;
  };
  const connect = (a: number, b: number, c: number): void => {
    const [first, second, third] = [a, b, c].map((corner) => positions.slice(corner * 3, corner * 3 + 3) as unknown as Vec3) as [Vec3, Vec3, Vec3];
    const face = cross3(minus3(second, first), minus3(third, first));
    if (lengthOf(...face) < SAME * SAME) return;
    const wanted = normals.slice(a * 3, a * 3 + 3) as unknown as Vec3;
    indices.push(...(dot3(face, wanted) > 0 ? [a, b, c] : [a, c, b]));
  };
  const around = profile.reduce<number[]>((lengths, { at }, index) => [...lengths, index === 0 ? 0 : lengths[index - 1]! + lengthOf(at[0] - profile[index - 1]!.at[0], at[1] - profile[index - 1]!.at[1])], []);
  let gone = 0;
  for (let index = 0; index < stops.length - (isClosed ? 0 : 1); index += 1) {
    const [from, to] = [stops[index]!, stops[(index + 1) % stops.length]!];
    const along = unit(minus3(to.at, from.at));
    const straighten = (way: Vec3): Vec3 => unit(minus3(way, [along[0] * dot3(way, along), along[1] * dot3(way, along), along[2] * dot3(way, along)]));
    const [side, out] = [straighten(from.side), straighten(from.out)];
    const [start, end] = [gone, gone + lengthOf(...minus3(to.at, from.at))];
    gone = end;
    const pairs = profile.map(({ at, normal }, step) => {
      const facing = unit([0, 1, 2].map((axis) => side[axis]! * normal[0] + out[axis]! * normal[1]) as unknown as Vec3);
      const [near, far] = [pointOf(from, at), pointOf(to, at)];
      return [add(near, facing, [start + dot3(minus3(near, from.at), along), around[step]!]), add(far, facing, [end + dot3(minus3(far, to.at), along), around[step]!])] as const;
    });
    pairs.slice(1).forEach(([near, far], step) => {
      const [nearBefore, farBefore] = pairs[step]!;
      connect(nearBefore, farBefore, far);
      connect(nearBefore, far, near);
    });
    if (isClosed) continue;
    for (const [stop, facing, isEnd] of [[from, [-along[0], -along[1], -along[2]] as Vec3, index === 0], [to, along, index === stops.length - 2]] as const) {
      if (!isEnd) continue;
      const cap = profile.map(({ at }) => add(pointOf(stop, at), facing, at));
      for (let step = 2; step < cap.length; step += 1) connect(cap[0]!, cap[step - 1]!, cap[step]!);
    }
  }
  return { material, positions, normals, places, indices };
}

export function standIn(part: MadePart, { origin, across, up, normal }: Frame): MadePart {
  const isMirrored = dot3(cross3(across, up), normal) < 0;
  const turn = (list: readonly number[], from: Vec3): readonly number[] =>
    Array.from({ length: list.length / 3 }, (_, index) => list.slice(index * 3, index * 3 + 3)).flatMap(([x, y, z]) => [0, 1, 2].map((axis) => from[axis]! + across[axis]! * x! + up[axis]! * y! + normal[axis]! * z!));
  const indices = isMirrored ? Array.from({ length: part.indices.length / 3 }, (_, index) => part.indices.slice(index * 3, index * 3 + 3)).flatMap(([a, b, c]) => [a!, c!, b!]) : part.indices;
  return { ...part, positions: turn(part.positions, origin), normals: turn(part.normals, [0, 0, 0]), indices };
}
