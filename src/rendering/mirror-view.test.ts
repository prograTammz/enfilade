import * as THREE from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { buildHome } from '../home-builder/build-home.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Home, Opening, Room } from '../scene-contract/home.ts';
import type { Corners } from './flat-mirror.ts';
import { aimThroughMirror, chooseFront, findBounds, findRoomsInView, overlap, WHOLE, type Bounds } from './mirror-view.ts';

function createCamera(from: Vec3, at: Vec3): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.03, 100);
  camera.coordinateSystem = THREE.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  camera.position.set(...from);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  return camera;
}

const toScreen = (camera: THREE.Camera): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
const project = (place: Vec3, camera: THREE.Camera): THREE.Vector3 => {
  const { x, y, z, w } = new THREE.Vector4(...place, 1).applyMatrix4(toScreen(camera));
  return new THREE.Vector3(x / w, y / w, z / w);
};

const MIRROR: Corners = [[1, 0.5, 0], [2, 0.5, 0], [2, 2, 0], [1, 2, 0]];
const CAMERA = createCamera([0.4, 1.6, 2], [1.6, 1.2, 0]);

test('the front of a mirror is the side with more room before it', () => {
  const room = { id: 'room', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.7, floor: 'oak' } as Room;
  const toEast: Corners = [[0.02, 0.3, 2], [0.02, 0.3, 1], [0.02, 2, 1], [0.02, 2, 2]];
  const toWest: Corners = [[0.01, 0.3, 1], [0.01, 0.3, 2], [0.01, 2, 2], [0.01, 2, 1]];
  const [toFloor, toCeiling]: readonly Corners[] = [[[1, 2.6, 1], [2, 2.6, 1], [2, 2.6, 2], [1, 2.6, 2]], [[1, 2.61, 2], [2, 2.61, 2], [2, 2.61, 1], [1, 2.61, 1]]];
  for (const [front, back] of [[toEast, toWest], [toFloor, toCeiling]]) {
    expect(chooseFront([front!, back!], room)).toBe(front);
    expect(chooseFront([back!, front!], room)).toBe(front);
  }
});

describe('what a mirror shows', () => {
  const aim = (bounds: Bounds): THREE.Camera => {
    const mirrored = new THREE.Camera();
    aimThroughMirror(mirrored, CAMERA, MIRROR, bounds);
    return mirrored;
  };

  test('is where a thing would be if it stood behind the glass, turned around', () => {
    for (const [x, y, z] of [[1.5, 1, 1], [2.5, 0.2, 3], [1.1, 2, 0.4]] as const) {
      const [seen, behind] = [project([x, y, z], aim(WHOLE)), project([x, y, -z], CAMERA)];
      expect(seen.x).toBeCloseTo(-behind.x);
      expect(seen.y).toBeCloseTo(behind.y);
    }
  });

  test('starts at the glass, and leaves out what is behind it', () => {
    const mirrored = aim(WHOLE);
    expect(project([1.5, 1, 0], mirrored).z).toBeCloseTo(0);
    expect(project([1.5, 1, 0.01], mirrored).z).toBeGreaterThan(0);
    expect(project([1.5, 1, 4], mirrored).z).toBeLessThan(1);
    expect(project([1.5, 1, -0.1], mirrored).z).toBeLessThan(0);
  });

  test('fills the picture with just the part that is seen', () => {
    const bounds = findBounds(MIRROR, toScreen(CAMERA))!;
    const seen = MIRROR.map((corner) => project(corner, aim(bounds)));
    expect(Math.min(...seen.map(({ x }) => x))).toBeCloseTo(-1);
    expect(Math.max(...seen.map(({ x }) => x))).toBeCloseTo(1);
    expect(Math.min(...seen.map(({ y }) => y))).toBeCloseTo(-1);
    expect(Math.max(...seen.map(({ y }) => y))).toBeCloseTo(1);
  });

  test('keeps the front of things in front', () => {
    expect(aim(WHOLE).matrixWorld.determinant()).toBeCloseTo(1);
    const { elements } = aim(WHOLE).projectionMatrix;
    expect(elements[0]! * elements[5]!).toBeGreaterThan(0);
  });
});

describe('the part of the screen that a shape takes', () => {
  test('ends at the edge of the screen, also for a shape that goes past the eye', () => {
    const bounds = findBounds([[0.4, 0, 1], [0.4, 0, 9], [0.6, 3, 9], [0.6, 3, 1]], toScreen(CAMERA));
    for (const side of Object.values(bounds ?? {})) expect(Math.abs(side)).toBeLessThanOrEqual(1 + 1e-6);
  });

  test('is nothing for a shape behind the eye or beside the view', () => {
    expect(findBounds([[0, 0, 5], [1, 0, 5], [1, 2, 5], [0, 2, 5]], toScreen(CAMERA))).toBeNull();
    expect(findBounds([[-9, 0, 0], [-8, 0, 0], [-8, 2, 0], [-9, 2, 0]], toScreen(CAMERA))).toBeNull();
  });

  test('is what two parts share', () => {
    expect(overlap(WHOLE, { left: 0.5, right: 3, low: -2, high: 0 })).toEqual({ left: 0.5, right: 1, low: -1, high: 0 });
    expect(overlap({ ...WHOLE, right: 0 }, { ...WHOLE, left: 0.1 })).toBeNull();
  });
});

describe('the rooms in view', () => {
  const room = (id: string, left: number): Room => ({ id, outline: [[left, 0], [left + 3, 0], [left + 3, 3], [left, 3]], height: 2.6, floor: 'oak' });
  const ROOMS = [room('living', 0), room('hallway', 3.12), room('bathroom', 6.24)];
  const between = (id: string, owner: string): Opening => ({ id, wall: [owner, 1], at: 1, width: 0.9, height: 2.1, kind: 'door', hinge: 'start', swing: 'in' }) as Opening;
  const { holes } = buildHome({ rooms: ROOMS, openings: [between('first', 'living'), between('second', 'hallway')] } as unknown as Home);
  const look = (from: Vec3, at: Vec3, open: readonly string[]): ReadonlyMap<string, Bounds> => findRoomsInView(ROOMS, holes, ({ opening }) => open.includes(opening.id), [from[0], from[2]], toScreen(createCamera(from, at)));
  const [EYE, EAST, WEST]: readonly Vec3[] = [[1.5, 1.6, 1.45], [9, 1.2, 1.45], [-9, 1.2, 1.45]];

  test('are the own room, and those behind open doors', () => {
    expect([...look(EYE!, EAST!, []).keys()]).toEqual(['living']);
    expect([...look(EYE!, EAST!, ['second']).keys()]).toEqual(['living']);
    expect([...look(EYE!, EAST!, ['first', 'second']).keys()]).toEqual(['living', 'hallway', 'bathroom']);
    expect([...look(EYE!, WEST!, ['first', 'second']).keys()]).toEqual(['living']);
  });

  test('are seen through the doorway only', () => {
    const seen = look(EYE!, EAST!, ['first', 'second']);
    expect(seen.get('living')).toEqual(WHOLE);
    const [near, far] = ['hallway', 'bathroom'].map((id) => seen.get(id)!) as [Bounds, Bounds];
    expect(near.right - near.left).toBeLessThan(0.8);
    expect(far.right - far.left).toBeLessThan(near.right - near.left);
  });

  test('are both rooms for an eye in the doorway', () => {
    expect([...look([3.06, 1.6, 1.45], EAST!, ['first']).entries()]).toEqual([['living', WHOLE], ['hallway', WHOLE]]);
  });
});
