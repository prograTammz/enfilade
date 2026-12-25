import * as THREE from 'three/webgpu';
import { cubeTexture, Fn, If, Loop, normalWorld, positionWorld, positionWorldDirection, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Room } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import { LEVELS, SIDE, spreadRays } from './blur.ts';

export interface Reflections {
  in(room: string): THREE.Node;
  capture(renderer: THREE.WebGPURenderer, scene: THREE.Scene): void;
  refresh(first: string | undefined): void;
  followLight(): void;
  work(renderer: THREE.WebGPURenderer, scene: THREE.Scene): boolean;
}

type Step = (renderer: THREE.WebGPURenderer, scene: THREE.Scene) => void;

const [NEAR, FAR] = [0.02, 100];
const SHARP_SAMPLES = 4;
const SIDES = 6;
const TINY = 1e-4;
const FARTHEST = 100;

type Direction = THREE.Node<'vec3'>;

function createCube(settings: THREE.RenderTargetOptions): THREE.CubeRenderTarget {
  return new THREE.CubeRenderTarget(SIDE, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, ...settings });
}

function reachShell({ outline, height }: Room): (place: Direction, towards: Direction) => THREE.Node<'float'> {
  const sides = sidesOf(outline);
  const lines = uniformArray(sides.map(({ from, along }) => new THREE.Vector4(...from, ...along)), 'vec4');
  const facings = uniformArray(sides.map(({ outward, length }) => new THREE.Vector4(...outward, length, 0)), 'vec4');
  const top = uniform(height);
  return (place, towards) => {
    const reach = towards.y.greaterThan(0).select(top.sub(place.y), place.y).div(towards.y.abs().max(TINY)).clamp(0, FARTHEST).toVar();
    Loop(sides.length, ({ i }) => {
      const [line, facing] = [vec4(lines.element(i) as unknown as THREE.Node<'vec4'>), vec4(facings.element(i) as unknown as THREE.Node<'vec4'>)];
      const gone = towards.xz.dot(facing.xy).toVar();
      const own = line.xy.sub(place.xz).dot(facing.xy).div(gone.max(TINY)).toVar();
      const across = place.xz.add(towards.xz.mul(own)).sub(line.xy).dot(line.zw);
      If(gone.greaterThan(TINY).and(own.greaterThan(0)).and(own.lessThan(reach)).and(across.greaterThan(0)).and(across.lessThan(facing.z)), () => void reach.assign(own));
    });
    return reach;
  };
}

function reflect(map: THREE.CubeTexture, room: Room, centre: Vec3, strength: THREE.Node<'float'>): THREE.Node {
  const middle = uniform(new THREE.Vector3(...centre));
  const findShell = reachShell(room);
  return Fn((builder: THREE.NodeBuilder) => {
    const { getUV, getTextureLevel } = builder.context as { readonly getUV: () => Direction; readonly getTextureLevel: () => THREE.Node<'float'> };
    if (getUV() === (normalWorld as unknown)) return vec3(0);
    const towards = getUV().toVar();
    const level = getTextureLevel().mul(LEVELS - 1);
    const place = positionWorld.add(towards.mul(findShell(positionWorld, towards)));
    return cubeTexture(map, place.sub(middle)).level(level).rgb.mul(strength);
  })();
}

export const weaken = (before: number, now: number): number => (before > now ? now / before : 1);

export function createReflections(rooms: readonly Room[], viewpointOf: (room: Room) => Vec3, brightnessIn: (room: string) => number = () => 1): Reflections {
  const maps = new Map(rooms.map((room) => {
    const centre = viewpointOf(room);
    const cube = createCube({ depthBuffer: false, generateMipmaps: false });
    cube.texture.mipmaps = Array.from({ length: LEVELS }, (_, level) => ({ width: SIDE >> level, height: SIDE >> level })) as unknown as typeof cube.texture.mipmaps;
    const strength = uniform(1);
    return [room.id, { cube, centre, strength, node: reflect(cube.texture, room, centre, strength), seen: { brightness: 1, next: 1 } }];
  }));
  const colours = createCube({ samples: SHARP_SAMPLES, generateMipmaps: true });
  const [eye, painter, box] = [new THREE.CubeCamera(NEAR, FAR, colours), new THREE.CubeCamera(0.1, 10, colours), new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2))];
  const look = Fn(() => positionWorldDirection.normalize())();
  const blurs = Array.from({ length: LEVELS }, (_, level) => {
    const material = new THREE.NodeMaterial();
    material.side = THREE.BackSide;
    material.depthTest = material.depthWrite = false;
    material.fragmentNode = gather(colours.texture, look, level);
    return material;
  });
  const listSteps = (room: string): readonly Step[] => {
    const { cube, centre, seen, strength } = maps.get(room)!;
    return [
      () => void (seen.next = brightnessIn(room)),
      ...Array.from({ length: SIDES }, (_, side): Step => (renderer, scene) => {
        eye.position.set(...centre);
        drawSide(renderer, scene, eye, side);
      }),
      ...blurs.map((material, level): Step => (renderer) => {
        box.material = material;
        Object.assign(painter, { renderTarget: cube, activeMipmapLevel: level });
        painter.update(renderer, box as unknown as THREE.Scene);
      }),
      () => {
        seen.brightness = seen.next;
        strength.value = weaken(seen.brightness, brightnessIn(room));
      },
    ];
  };
  let waiting: readonly Step[] = [];
  const followLight = (): void => {
    for (const [room, { seen, strength }] of maps) strength.value = weaken(seen.brightness, brightnessIn(room));
  };
  return {
    followLight,
    in: (room) => maps.get(room)!.node,
    capture(renderer, scene) {
      waiting = [];
      for (const room of maps.keys()) for (const step of listSteps(room)) step(renderer, scene);
    },
    refresh(first) {
      followLight();
      waiting = [...maps.keys()].toSorted((a, b) => Number(b === first) - Number(a === first)).flatMap(listSteps);
    },
    work(renderer, scene) {
      const [step, ...rest] = waiting;
      step?.(renderer, scene);
      waiting = rest;
      return step !== undefined;
    },
  };
}

function drawSide(renderer: THREE.WebGPURenderer, scene: THREE.Scene, eye: THREE.CubeCamera, side: number): void {
  if (eye.coordinateSystem !== renderer.coordinateSystem) {
    eye.coordinateSystem = renderer.coordinateSystem;
    eye.updateCoordinateSystem();
  }
  eye.updateMatrixWorld();
  const before = renderer.getRenderTarget();
  eye.renderTarget.texture.mipmapsAutoUpdate = side === SIDES - 1;
  renderer.setRenderTarget(eye.renderTarget as unknown as THREE.RenderTarget, side);
  renderer.render(scene, eye.children[side] as THREE.PerspectiveCamera);
  renderer.setRenderTarget(before);
}

function gather(colours: THREE.CubeTexture, towards: Direction, level: number): THREE.Node {
  const see = (way: Direction, blur: THREE.Node<'float'> | number) => vec4(cubeTexture(colours, way).level(blur as THREE.Node<'float'>).rgb, 1);
  if (level === 0) return see(towards, 0);
  const rays = spreadRays(level);
  const table = uniformArray(rays.map((ray) => new THREE.Vector4(...ray)), 'vec4');
  const total = rays.reduce((sum, [, , up]) => sum + up, 0);
  return Fn(() => {
    const across = towards.y.abs().lessThan(0.9).select(vec3(0, 1, 0), vec3(1, 0, 0)).cross(towards).normalize().toVar();
    const back = towards.cross(across).toVar();
    const sum = vec4(0).toVar();
    Loop(rays.length, ({ i }) => {
      const ray = vec4(table.element(i) as unknown as THREE.Node<'vec4'>);
      const way = across.mul(ray.x).add(back.mul(ray.y)).add(towards.mul(ray.z));
      sum.addAssign(see(way, ray.w).mul(ray.z));
    });
    return sum.div(total);
  })();
}
