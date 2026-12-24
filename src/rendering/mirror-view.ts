import * as THREE from 'three/webgpu';
import type { Hole } from '../home-builder/openings.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { THICKEST_WALL, type Point, type Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, sidesOf } from '../scene-contract/plan.ts';
import { cross, dot, minus, unit, type Corners } from './flat-mirror.ts';

export interface Bounds {
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
}

export const WHOLE: Bounds = { left: -1, right: 1, low: -1, high: 1 };
const TINY = 1e-6;
const EDGES: readonly (readonly [number, number, number, number])[] = [[0, 0, 0, 1], [1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 0, 1], [0, -1, 0, 1]];

export const normalOf = ([a, b, , d]: Corners): Vec3 => unit(cross(minus(b, a), minus(d, a)));

function measureRoomAhead(corners: Corners, { outline, height }: Room): number {
  const [x, y, z] = normalOf(corners);
  const middle = corners[0].map((part, axis) => (part + corners[2][axis]!) / 2) as unknown as Vec3;
  const walls = sidesOf(outline).flatMap(({ from, outward }) => {
    const gone = x * outward[0] + z * outward[1];
    return gone > TINY ? [((from[0] - middle[0]) * outward[0] + (from[1] - middle[2]) * outward[1]) / gone] : [];
  });
  return Math.min(...walls, ...(Math.abs(y) > TINY ? [((y > 0 ? height : 0) - middle[1]) / y] : []));
}

export const chooseFront = (faces: readonly Corners[], room: Room): Corners => faces.reduce((best, face) => (measureRoomAhead(face, room) > measureRoomAhead(best, room) ? face : best));

export function findBounds(corners: readonly Vec3[], toScreen: THREE.Matrix4): Bounds | null {
  let shape = corners.map((corner) => new THREE.Vector4(...corner, 1).applyMatrix4(toScreen));
  for (const edge of EDGES) {
    const inside = (corner: THREE.Vector4): number => corner.dot(new THREE.Vector4(...edge)) - TINY;
    shape = shape.flatMap((corner, index) => {
      const next = shape[(index + 1) % shape.length]!;
      const [here, there] = [inside(corner), inside(next)];
      const kept = here >= 0 ? [corner] : [];
      return here >= 0 === there >= 0 ? kept : [...kept, corner.clone().lerp(next, here / (here - there))];
    });
  }
  if (shape.length < 3) return null;
  const [across, up] = [shape.map(({ x, w }) => x / w), shape.map(({ y, w }) => y / w)];
  return { left: Math.min(...across), right: Math.max(...across), low: Math.min(...up), high: Math.max(...up) };
}

export function overlap(a: Bounds, b: Bounds): Bounds | null {
  const shared = { left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), low: Math.max(a.low, b.low), high: Math.min(a.high, b.high) };
  return shared.right - shared.left > TINY && shared.high - shared.low > TINY ? shared : null;
}

const join = (a: Bounds, b: Bounds): Bounds => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), low: Math.min(a.low, b.low), high: Math.max(a.high, b.high) });

function findOwnRooms(rooms: readonly Room[], place: Point): readonly Room[] {
  const own = rooms.filter(({ outline }) => isInside(place, outline));
  if (own.length > 0) return own;
  const near = rooms.filter(({ outline }) => sidesOf(outline).some((side) => distanceToSide(place, side) <= THICKEST_WALL));
  return near.length > 0 ? near : rooms;
}

export function findRoomsInView(rooms: readonly Room[], holes: readonly Hole[], isOpen: (hole: Hole) => boolean, place: Point, toScreen: THREE.Matrix4): ReadonlyMap<string, Bounds> {
  const found = new Map<string, Bounds>();
  const enter = (room: string, seen: Bounds, path: readonly string[]): void => {
    const known = found.get(room);
    found.set(room, known ? join(known, seen) : seen);
    for (const hole of holes) {
      const ends = hole.beyond ? [hole.room.id, hole.beyond.room.id] : [];
      const next = ends[1 - ends.indexOf(room)];
      if (!ends.includes(room) || next === undefined || path.includes(next) || !isOpen(hole)) continue;
      const [start, end] = ends[0] === room ? hole.near : hole.far;
      const edge = findBounds([[start[0], hole.low, start[1]], [end[0], hole.low, end[1]], [end[0], hole.high, end[1]], [start[0], hole.high, start[1]]], toScreen);
      const through = edge && overlap(edge, seen);
      if (through) enter(next, through, [...path, next]);
    }
  };
  for (const { id } of findOwnRooms(rooms, place)) enter(id, WHOLE, [id]);
  return found;
}

export function aimThroughMirror(mirrored: THREE.Camera, camera: THREE.Camera, corners: Corners, { left, right, low, high }: Bounds): void {
  const normal = normalOf(corners);
  const [x, y, z] = normal;
  const depth = dot(normal, corners[0]);
  const reflect = new THREE.Matrix4().set(1 - 2 * x * x, -2 * x * y, -2 * x * z, 2 * depth * x, -2 * y * x, 1 - 2 * y * y, -2 * y * z, 2 * depth * y, -2 * z * x, -2 * z * y, 1 - 2 * z * z, 2 * depth * z, 0, 0, 0, 1);
  const flip = new THREE.Matrix4().makeScale(-1, 1, 1);
  mirrored.matrixWorldInverse.multiplyMatrices(flip, camera.matrixWorldInverse).multiply(reflect);
  mirrored.matrixWorld.copy(mirrored.matrixWorldInverse).invert();

  const [wide, tall] = [2 / (right - left), 2 / (high - low)];
  const crop = new THREE.Matrix4().set(wide, 0, 0, ((right + left) / 2) * wide, 0, tall, 0, (-(high + low) / 2) * tall, 0, 0, 1, 0, 0, 0, 0, 1);
  const projection = mirrored.projectionMatrix.multiplyMatrices(crop, flip).multiply(camera.projectionMatrix).multiply(flip);
  const back = projection.clone().invert();
  const plane = new THREE.Plane(new THREE.Vector3(...normal), -depth).applyMatrix4(mirrored.matrixWorldInverse);
  const edge = new THREE.Vector4(...plane.normal, plane.constant);
  const seen = edge.clone().applyMatrix4(back.clone().transpose());
  const farthest = new THREE.Vector4(Math.sign(seen.x), Math.sign(seen.y), 1, 1).applyMatrix4(back);
  edge.divideScalar(edge.dot(farthest));
  [projection.elements[2], projection.elements[6], projection.elements[10], projection.elements[14]] = edge.toArray();
  mirrored.projectionMatrixInverse.copy(projection).invert();
}
