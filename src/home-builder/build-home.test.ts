import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home, Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf, signedArea } from '../scene-contract/plan.ts';
import { buildHome } from './build-home.ts';
import { facesOf, layOutLight, lightCoordinates } from './light-layout.ts';
import { cross3, dot3, minus3, type Surface, type Vec3 } from './surface.ts';

function parse(text: string): Home {
  const { home, problems } = checkHome(text);
  expect(problems).toEqual([]);
  return home!;
}

const fixture = (name: string): Home => parse(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8'));

const corner = parse(
  JSON.stringify({
    format: 1,
    rooms: [
      { id: 'bend', outline: [[0, 0], [6, 0], [6, 2.5], [2.5, 2.5], [2.5, 6], [0, 6]], height: 2.6, floor: 'oak' },
      { id: 'bath', outline: [[2.62, 4.62], [2.62, 2.62], [5, 2.62], [5, 4.62]], height: 2.3, floor: 'tiles' },
    ],
    openings: [
      { id: 'bath-door', kind: 'door', wall: ['bath', 1], at: 0, width: 0.8, height: 2.1, hinge: 'end', swing: 'in' },
      { id: 'tall-window', kind: 'window', wall: ['bend', 0], at: 1, width: 3, height: 2.6, sill: 0 },
      { id: 'front', kind: 'door', wall: ['bend', 4], at: 1, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' },
    ],
    items: [],
    materials: [{ id: 'oak', colour: '#b08a5e', roughness: 0.6 }, { id: 'tiles', colour: '#c9d0d2', roughness: 0.3 }],
  }),
);

const homes: readonly (readonly [string, Home])[] = [['plain', fixture('plain')], ['slanted', fixture('slanted')], ['L-shaped', corner]];

const trianglesOf = ({ corners }: Surface): readonly (readonly [Vec3, Vec3, Vec3])[] =>
  Array.from({ length: corners.length / 3 }, (_, index) => [corners[index * 3]!, corners[index * 3 + 1]!, corners[index * 3 + 2]!] as const);
const areaOf = (surface: Surface): number => trianglesOf(surface).reduce((sum, [a, b, c]) => sum + Math.hypot(...cross3(minus3(b, a), minus3(c, a))) / 2, 0);
const add = (surfaces: readonly Surface[], part: Surface['part']): number => surfaces.filter((surface) => surface.part === part).reduce((sum, surface) => sum + areaOf(surface), 0);
const key = (point: Vec3): string => point.map((value) => (Math.round(value * 1e4) / 1e4 + 0).toFixed(4)).join();
const isInRoom = ([x, , z]: Vec3, { outline }: Room): boolean => isInside([x, z], outline);

test('a doorway has the floor of the room that sees it when the door is shut', () => {
  const { surfaces } = buildHome(corner);
  expect(surfaces.find(({ id }) => id === 'bath-door/bottom')).toMatchObject({ room: 'bend', finish: 'oak' });
  expect(surfaces.find(({ id }) => id === 'front/bottom')).toMatchObject({ room: 'bend', finish: 'oak' });
});

describe.each(homes)('the %s home', (_name, home) => {
  const building = buildHome(home);
  const { surfaces, holes, swings, leaves } = building;

  test('has no gaps and no doubled faces', () => {
    const edges = new Map<string, number>();
    for (const [a, b, c] of surfaces.flatMap(trianglesOf)) for (const [from, to] of [[a, b], [b, c], [c, a]] as const) edges.set(`${key(from)}|${key(to)}`, (edges.get(`${key(from)}|${key(to)}`) ?? 0) + 1);
    expect([...edges.values()].filter((uses) => uses !== 1)).toEqual([]);
    const open = [...edges.keys()].filter((edge) => !edges.has(edge.split('|').toReversed().join('|')));
    const ends = [0, ...home.rooms.map(({ height }) => height + 0.3)];
    for (const edge of open) {
      const [from, to] = edge.split('|').map((point) => point.split(',').map(Number) as unknown as Vec3) as [Vec3, Vec3];
      const roomsBeside = home.rooms.filter(({ height }) => height + 0.3 >= from[1] - 1e-3);
      const distances = roomsBeside.map(({ outline }) => Math.min(...sidesOf(outline).flatMap((side) => [from, to].map(([x, , z]) => distanceToSide([x, z], side)))));
      const away = from[1] < 1e-3 ? Math.min(...distances) : Math.max(...distances);
      expect(from[1], edge).toBeCloseTo(to[1]);
      expect(ends.some((end) => Math.abs(end - from[1]) < 1e-3), edge).toBe(true);
      expect(away, edge).toBeGreaterThan(0.29);
    }
  });

  test('has every face pointing the right way', () => {
    for (const { id, part, room, frame, corners } of surfaces) {
      const own = home.rooms.find((candidate) => candidate.id === room)!;
      for (const [a, b, c] of trianglesOf({ corners } as Surface)) {
        const across = cross3(minus3(b, a), minus3(c, a));
        const size = Math.hypot(...across);
        expect(size, id).toBeGreaterThan(1e-7);
        expect(dot3(across, frame.normal) / size, id).toBeGreaterThan(0.9999);
        if (part !== 'wall') continue;
        const front = [0, 1, 2].map((axis) => (a[axis]! + b[axis]! + c[axis]!) / 3 + frame.normal[axis]! * 0.01) as unknown as Vec3;
        expect(isInRoom(front, own), id).toBe(true);
      }
    }
  });

  test('is as big as its numbers say', () => {
    const floors = home.rooms.reduce((sum, { outline }) => sum + Math.abs(signedArea(outline)), 0);
    const walls = home.rooms.reduce((sum, { outline, height }) => sum + sidesOf(outline).reduce((length, side) => length + side.length, 0) * height, 0);
    const cut = holes.reduce((sum, { opening, beyond }) => sum + opening.width * opening.height * (beyond ? 2 : 1), 0);
    expect(add(surfaces, 'floor')).toBeCloseTo(floors, 4);
    expect(add(surfaces, 'ceiling')).toBeCloseTo(floors, 4);
    expect(add(surfaces, 'wall')).toBeCloseTo(walls - cut, 3);
  });

  test('gives every closed door a face on both sides that fills its opening', () => {
    for (const [index, { front, back }] of leaves.entries()) {
      const { id, width, height } = swings[index]!;
      const { near, far, low, high } = holes.find(({ opening }) => opening.id === id)!;
      const frame = [...near, ...far].flatMap(([x, z]) => [low, high].map((y): Vec3 => [x, y, z]));
      expect(areaOf(front)).toBeCloseTo(width * height);
      expect(areaOf(back)).toBeCloseTo(width * height);
      expect(dot3(front.frame.normal, back.frame.normal)).toBeCloseTo(-1);
      for (const point of front.corners) expect(Math.min(...frame.map((end) => Math.hypot(...minus3(point, end)))), id).toBeLessThan(1e-6);
      for (const [a, b, c] of [front, back].flatMap(trianglesOf)) expect(Math.hypot(...cross3(minus3(b, a), minus3(c, a)))).toBeGreaterThan(0.1);
      for (const face of [front, back]) for (const [a, b, c] of trianglesOf(face)) expect(dot3(cross3(minus3(b, a), minus3(c, a)), face.frame.normal)).toBeGreaterThan(0);
    }
  });

  test('gives every surface its own place in the light map', () => {
    const faces = facesOf(building);
    const layout = layOutLight(faces, 1024);
    const places = [...layout.places.entries()];
    expect(places).toHaveLength(surfaces.length + swings.length * 2);
    expect(layout.texelsPerMetre).toBeGreaterThan(40);
    for (const [index, [id, a]] of places.entries()) {
      for (const [other, b] of places.slice(index + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `${id} and ${other}`).toBe(true);
      }
    }
    for (const surface of faces) {
      const { x, y, width, height } = layout.places.get(surface.id)!;
      for (const point of surface.corners) {
        const [u, v] = lightCoordinates(surface, layout, point).map((part) => part * 1024) as [number, number];
        expect(u >= x + 2 && u <= x + width - 2 && v >= y + 2 && v <= y + height - 2, surface.id).toBe(true);
      }
    }
  });
});

test('holds the right amount of air', () => {
  const { surfaces } = buildHome(fixture('plain'));
  const inside = surfaces.filter(({ part }) => part !== 'outside').flatMap(trianglesOf);
  const through = (point: Vec3, normal: Vec3, area: number): number => (dot3(point, normal) * area) / 3;
  const shell = inside.reduce((sum, [a, b, c]) => sum + dot3(a, cross3(b, c)) / 6, 0);
  const caps = through([0, 0, -0.3], [0, 0, 1], 2 * 1.4) + through([-0.3, 0, 0], [1, 0, 0], 0.9 * 2.1);
  const rooms = (5 * 4 + 3 * 4) * 2.7;
  const openings = 0.8 * 2.1 * 0.12 + 2 * 1.4 * 0.3 + 0.9 * 2.1 * 0.3;
  expect(-(shell + caps)).toBeCloseTo(rooms + openings, 4);
});

test('builds a room the same way whichever direction it is drawn in', () => {
  const home = fixture('plain');
  const [main, side] = home.rooms;
  const turned: Point[] = side!.outline.toReversed();
  const measureAll = (one: Home): readonly number[] => (['floor', 'wall', 'reveal', 'outside'] as const).map((part) => Math.round(add(buildHome(one).surfaces, part) * 1e4));
  expect(measureAll({ ...home, rooms: [main!, { ...side!, outline: turned }] })).toEqual(measureAll(home));
});
