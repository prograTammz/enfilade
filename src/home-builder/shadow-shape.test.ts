import { readFileSync } from 'node:fs';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Ray, Vector3 } from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import { expect, test } from 'vitest';
import { buildSolids } from '../physics/solids.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Point } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import { towardsSun } from '../scene-contract/sun.ts';
import { findHoles, type Hole } from './openings.ts';
import { growOutline } from './outside.ts';
import { buildLightSeal, buildShadowShape, type Block } from './shadow-shape.ts';
import type { Vec3 } from './surface.ts';

const STEP = 0.01;
const NEARBY = 0.012;

function createRandom(seed: number): (least: number, most: number) => number {
  let state = seed;
  return (least, most) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return least + ((most - least) * state) / 2147483648;
  };
}

interface Shell {
  readonly outline: readonly Point[];
  readonly top: number;
}

function seesTheSky(home: Home, shells: readonly Shell[], holes: readonly Hole[], [x, y, z]: Vec3, way: Vec3): boolean {
  const isFree = (place: Point, up: number): boolean =>
    home.rooms.some((room) => up < room.height && isInside(place, room.outline)) ||
    holes.some(({ near, far, low, high }) => up > low && up < high && isInside(place, [near[0], near[1], far[1], far[0]]));
  for (let reach = 0; ; reach += STEP) {
    const place: Point = [x + way[0] * reach, z + way[2] * reach];
    const up = y + way[1] * reach;
    if (isFree(place, up)) continue;
    return !shells.some(({ outline, top }) => up < top && isInside(place, outline));
  }
}

function aimAt(from: Vec3, { near, low, high }: Hole, random: (least: number, most: number) => number): Vec3 {
  const share = random(0, 1);
  const target: Vec3 = [near[0][0] + (near[1][0] - near[0][0]) * share, random(low, high), near[0][1] + (near[1][1] - near[0][1]) * share];
  const way = target.map((part, axis) => part - from[axis]!) as [number, number, number];
  const length = Math.hypot(...way);
  return [way[0] / length, way[1] / length, way[2] / length];
}

interface Stage {
  readonly home: Home;
  readonly canSee: (from: Vec3, way: Vec3) => boolean;
  readonly isBlocked: (from: Vec3, way: Vec3) => boolean;
}

type Shape = 'shadow shape' | 'light seal';

const BUILD: Readonly<Record<Shape, (home: Home, blocks: readonly Block[]) => readonly Vec3[]>> = { 'shadow shape': buildShadowShape, 'light seal': buildLightSeal };
const SHAPES = (['shadow shape', 'light seal'] as const).flatMap((shape) => ['plain', 'slanted', 'door-ahead'].map((name) => [shape, name] as const));

function prepare(name: string, shape: Shape): Stage {
  const { home } = checkHome(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8'));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(BUILD[shape](home!, buildSolids(home!, findHoles(home!))).flat(), 3));
  const tree = new MeshBVH(geometry);
  const holes = findHoles(home!);
  const shells = home!.rooms.map((room) => ({ outline: growOutline(room.outline, 0.3), top: room.height + 0.3 }));
  return {
    home: home!,
    canSee: (from, way) => seesTheSky(home!, shells, holes, from, way),
    isBlocked: (from, way) => tree.raycastFirst(new Ray(new Vector3(...from), new Vector3(...way)), DoubleSide) !== null,
  };
}

test.each(SHAPES)('the %s lets light into the %s fixture only through its openings', { timeout: 30_000 }, (shape, name) => {
  const { home, canSee, isBlocked } = prepare(name, shape);
  const holes = findHoles(home);
  const random = createRandom(7);
  const seen = { lit: 0, dark: 0 };
  for (let ray = 0; ray < 1200; ray += 1) {
    const room = home.rooms[ray % home.rooms.length]!;
    const [x, z] = [0, 1].map((axis) => random(Math.min(...room.outline.map((corner) => corner[axis]!)), Math.max(...room.outline.map((corner) => corner[axis]!)))) as [number, number];
    if (!isInside([x, z], room.outline)) continue;
    const from: Vec3 = [x, random(0.01, room.height - 0.01), z];
    const way = ray % 4 < 2 ? towardsSun({ compass: random(0, 360), height: random(2, 70) }) : aimAt(from, holes[ray % holes.length]!, random);
    if (way[1] < 0.02) continue;
    const sides: readonly Vec3[] = [[0, 0, 0], [NEARBY, 0, 0], [-NEARBY, 0, 0], [0, NEARBY, 0], [0, -NEARBY, 0], [0, 0, NEARBY], [0, 0, -NEARBY]];
    const views = sides.map(([dx, dy, dz]) => canSee([from[0] + dx, from[1] + dy, from[2] + dz], way));
    if (new Set(views).size > 1) continue;
    const isLit = !isBlocked(from, way);
    expect({ from, way, isLit }).toEqual({ from, way, isLit: views[0] });
    seen[isLit ? 'lit' : 'dark'] += 1;
  }
  expect(seen.lit).toBeGreaterThan(20);
  expect(seen.dark).toBeGreaterThan(200);
});

test.each(SHAPES)('the %s closes the joints of the %s fixture', { timeout: 30_000 }, (shape, name) => {
  const { home, canSee, isBlocked } = prepare(name, shape);
  const random = createRandom(11);
  let tried = 0;
  for (let ray = 0; ray < 1200; ray += 1) {
    const room = home.rooms[ray % home.rooms.length]!;
    const index = Math.floor(random(0, room.outline.length));
    const isAtCeiling = ray % 4 < 2;
    const reach = shape === 'light seal' && ray % 8 < 4 ? 0.0001 : 0.015;
    const share = isAtCeiling ? random(0, 1) : 0;
    const beside = (distance: number): Point => {
      const outline = growOutline(room.outline, distance);
      const [from, to] = [outline[index]!, outline[(index + 1) % outline.length]!];
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    };
    const [corner, outer] = [beside(0), beside(reach)];
    const up = isAtCeiling ? room.height : random(0.3, room.height - 0.3);
    const way = towardsSun({ compass: random(0, 360), height: random(3, 70) });
    const around: readonly Vec3[] = [beside(-0.015), beside(-0.045)].flatMap(([x, z]) => [0.015, 0.045].map((down): Vec3 => [x, up - down, z]));
    if (around.some((place) => canSee(place, way))) continue;
    tried += 1;
    const from: Vec3 = [outer[0], up + (isAtCeiling ? reach : 0), outer[1]];
    expect({ room: room.id, corner, up, way, isBlocked: isBlocked(from, way) }).toEqual({ room: room.id, corner, up, way, isBlocked: true });
  }
  expect(tried).toBeGreaterThan(500);
});
