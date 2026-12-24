import { spansAt, type PlacedItem } from '../home-builder/items.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf } from '../scene-contract/plan.ts';

const GAP = 0.1;
const ENOUGH = 0.6;
const RINGS = [0, 0.15, 0.3, 0.45, ENOUGH];
const WAYS: readonly Point[] = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];

function clearanceAt([x, z]: Point, height: number, { outline }: Room, items: readonly PlacedItem[]): number {
  const fromWall = Math.min(...sidesOf(outline).map((side) => distanceToSide([x, z], side)));
  const free = RINGS.findIndex((ring) => WAYS.some(([across, back]) => items.some((item) => spansAt(item, [x + across * ring, z + back * ring]).some(([low, high]) => low + item.low < height + ring && high + item.low > height - ring))));
  return Math.min(fromWall, free < 0 ? ENOUGH : (RINGS[free - 1] ?? 0));
}

export function chooseViewpoint(room: Room, placed: readonly PlacedItem[]): Vec3 {
  const { outline } = room;
  const items = placed.filter(({ item }) => item.room === room.id);
  const height = room.height / 2;
  const [across, back] = [0, 1].map((axis) => outline.map((corner) => corner[axis]!)) as [number[], number[]];
  const [left, near] = [Math.min(...across), Math.min(...back)];
  const [wide, deep] = [Math.max(...across) - left, Math.max(...back) - near];
  const [columns, rows] = [wide, deep].map((size) => Math.max(Math.round(size / GAP), 2)) as [number, number];
  const points = Array.from({ length: columns * rows }, (_, index): Point => [left + (((index % columns) + 0.5) / columns) * wide, near + ((Math.floor(index / columns) + 0.5) / rows) * deep]).filter((point) => isInside(point, outline));
  const middle: Point = [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];
  const found = points.map((point) => ({ point, clearance: clearanceAt(point, height, room, items), away: Math.hypot(point[0] - middle[0], point[1] - middle[1]) }));
  const best = found.reduce((a, b) => (b.clearance > a.clearance + 0.01 || (b.clearance > a.clearance - 0.01 && b.away < a.away) ? b : a));
  return [best.point[0], height, best.point[1]];
}
