import { THINNEST_WALL, type Home, type Point, type Room } from '../scene-contract/home.ts';
import { dot, sidesOf, signedArea, type Side } from '../scene-contract/plan.ts';
import { growOutline, ROOF } from './outside.ts';
import { fillOutline, type Frame, type Vec3 } from './surface.ts';

export interface Block {
  readonly id: string;
  readonly centre: Vec3;
  readonly half: Vec3;
  readonly along: Point;
}

const OVERLAP = 0.002;
const FACES: readonly (readonly [number, number, number, number])[] = [
  [0, 2, 3, 1],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [2, 6, 7, 3],
  [0, 4, 6, 2],
  [1, 3, 7, 5],
];

const split = ([a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3]): readonly Vec3[] => [a, b, c, a, c, d];

function fillBlock({ centre, half, along }: Block): readonly Vec3[] {
  const reach = half.map((part) => part + OVERLAP) as [number, number, number];
  const corners = Array.from({ length: 8 }, (_, index): Vec3 => {
    const [across, up, deep] = [0, 1, 2].map((axis) => ((index >> axis) & 1 ? 1 : -1) * reach[axis]!) as [number, number, number];
    return [centre[0] + along[0] * across - along[1] * deep, centre[1] + up, centre[2] + along[1] * across + along[0] * deep];
  });
  return FACES.flatMap(([a, b, c, d]) => split([corners[a]!, corners[b]!, corners[c]!, corners[d]!]));
}

function raiseToRoof(block: Block, rooms: readonly Room[]): Block {
  const [x, y, z] = block.centre;
  const top = y + block.half[1];
  const isHighest = rooms.some(({ id, height }) => block.id.startsWith(`${id}/`) && Math.abs(top - height) < OVERLAP);
  if (!isHighest) return block;
  return { ...block, centre: [x, y + ROOF / 2, z], half: [block.half[0], block.half[1] + ROOF / 2, block.half[2]] };
}

function fillColumn(outline: readonly Point[], low: number, high: number): readonly Vec3[] {
  const level = (y: number, normal: 1 | -1): Frame => ({ origin: [0, y, 0], across: [1, 0, 0], up: [0, 0, 1], normal: [0, normal, 0] });
  const isBackwards = signedArea(outline) > 0;
  const sides = outline.flatMap((from, index) => {
    const to = outline[(index + 1) % outline.length]!;
    const [a, b] = isBackwards ? [to, from] : [from, to];
    return split([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]]]);
  });
  return [...fillOutline(level(low, -1), outline), ...fillOutline(level(high, 1), outline), ...sides];
}

function fillPosts({ outline, height }: Room): readonly Vec3[] {
  const sides = sidesOf(outline);
  const outer = growOutline(outline, THINNEST_WALL);
  return sides.flatMap((side, index) => {
    const before = sides.at(index - 1)!;
    const pointsOutward = dot(before.along, side.outward) > 0;
    if (!pointsOutward) return [];
    const step = ({ outward }: Side): Point => [side.from[0] + outward[0] * THINNEST_WALL, side.from[1] + outward[1] * THINNEST_WALL];
    return fillColumn([side.from, step(before), outer[index]!, step(side)], 0, height + ROOF);
  });
}

export function buildShadowShape({ rooms, openings }: Home, blocks: readonly Block[]): readonly Vec3[] {
  const seeThrough = new Set(openings.map(({ id }) => id));
  const solid = blocks.filter(({ id }) => !seeThrough.has(id)).map((block) => raiseToRoof(block, rooms));
  const roofs = rooms.map(({ outline, height }) => fillColumn(growOutline(outline, OVERLAP), height - OVERLAP, height + ROOF));
  return [...solid.flatMap(fillBlock), ...roofs.flat(), ...rooms.flatMap(fillPosts)];
}
