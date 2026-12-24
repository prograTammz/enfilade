import * as THREE from 'three/webgpu';
import { bool, Break, cubeTexture, float, Fn, If, int, Loop, normalWorld, positionWorld, positionWorldDirection, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Room } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import { LEVELS, SIDE, spreadRays } from './blur.ts';

export interface Reflections {
  in(room: string): THREE.Node;
  capture(renderer: THREE.WebGPURenderer, scene: THREE.Scene, unseen: readonly THREE.Object3D[]): void;
}

const [NEAR, FAR] = [0.02, 100];
const SHARP_SAMPLES = 4;
const STEPS = 48;
const HIDDEN_BLUR = 3;
const HALVINGS = 4;
const A_BIT_FARTHER = 0.02;
const CLOSE_ENOUGH = 0.08;
const MIRROR_LEVEL = 0.5;
const TINY = 1e-4;
const FARTHEST = 100;

type Direction = THREE.Node<'vec3'>;

function createCube(settings: THREE.RenderTargetOptions): THREE.CubeRenderTarget {
  return new THREE.CubeRenderTarget(SIDE, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, ...settings });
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

function reflect(map: THREE.CubeTexture, room: Room, centre: Vec3): THREE.Node {
  const middle = uniform(new THREE.Vector3(...centre));
  const findShell = reachShell(room);
  return Fn((builder: THREE.NodeBuilder) => {
    const { getUV, getTextureLevel } = builder.context as { readonly getUV: () => Direction; readonly getTextureLevel: () => THREE.Node<'float'> };
    if (getUV() === (normalWorld as unknown)) return vec3(0);
    const towards = getUV().toVar();
    const level = getTextureLevel().mul(LEVELS - 1).toVar();
    const from = positionWorld.sub(middle).toVar();
    const pastSurface = (reach: THREE.Node<'float'>): THREE.Node<'float'> => {
      const place = from.add(towards.mul(reach));
      return place.length().mul(cubeTexture(map, place).level(int(0)).a).sub(1);
    };
    const shell = findShell(positionWorld, towards).toVar();
    const found = shell.toVar();
    If(level.lessThan(MIRROR_LEVEL), () => {
      const before = float(0).toVar();
      const [wasInFront, isFound] = [bool(true).toVar(), bool(false).toVar()];
      Loop(STEPS, ({ i }) => {
        const reach = shell.mul(float(i).add(1).div(STEPS)).toVar();
        const isInFront = pastSurface(reach).lessThan(0).toVar();
        If(wasInFront.and(isInFront.not()), () => {
          const [near, far] = [before.toVar(), reach.toVar()];
          Loop(HALVINGS, () => {
            const halfway = near.add(far).mul(0.5).toVar();
            If(pastSurface(halfway).lessThan(0), () => void near.assign(halfway)).Else(() => void far.assign(halfway));
          });
          If(pastSurface(far.add(A_BIT_FARTHER)).lessThan(CLOSE_ENOUGH), () => {
            found.assign(far);
            isFound.assign(true);
            Break();
          });
        });
        wasInFront.assign(isInFront);
        before.assign(reach);
      });
      If(isFound.not().and(pastSurface(shell).greaterThan(CLOSE_ENOUGH)), () => void level.assign(HIDDEN_BLUR));
    });
    return cubeTexture(map, from.add(towards.mul(found))).level(level).rgb;
  })();
}

export function createReflections(rooms: readonly Room[], viewpointOf: (room: Room) => Vec3): Reflections {
  const maps = new Map(rooms.map((room) => {
    const centre = viewpointOf(room);
    const cube = createCube({ depthBuffer: false, generateMipmaps: false });
    cube.texture.mipmaps = Array.from({ length: LEVELS }, (_, level) => ({ width: SIDE >> level, height: SIDE >> level })) as unknown as typeof cube.texture.mipmaps;
    return [room.id, { cube, centre, node: reflect(cube.texture, room, centre) }];
  }));
  return {
    in: (room) => maps.get(room)!.node,
    capture(renderer, scene, unseen) {
      const [colours, nearness] = [createCube({ samples: SHARP_SAMPLES, generateMipmaps: true }), createCube({ generateMipmaps: true })];
      const middle = uniform(new THREE.Vector3());
      const measure = new THREE.NodeMaterial();
      measure.fragmentNode = vec4(positionWorld.sub(middle).length().reciprocal(), 0, 0, 1);
      const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      const look = Fn(() => positionWorldDirection.normalize())();
      const blurs = Array.from({ length: LEVELS }, (_, level) => {
        const material = new THREE.NodeMaterial();
        material.side = THREE.BackSide;
        material.depthTest = material.depthWrite = false;
        material.fragmentNode = gather(colours.texture, nearness.texture, look, level);
        return material;
      });
      for (const { cube, centre } of maps.values()) {
        middle.value.set(...centre);
        const eye = new THREE.CubeCamera(NEAR, FAR, colours);
        eye.position.set(...centre);
        eye.update(renderer, scene);
        const { background, backgroundNode } = scene;
        Object.assign(scene, { overrideMaterial: measure, background: null, backgroundNode: null });
        const hidden = unseen.filter(({ visible }) => visible);
        for (const part of hidden) part.visible = false;
        eye.renderTarget = nearness;
        eye.update(renderer, scene);
        for (const part of hidden) part.visible = true;
        Object.assign(scene, { overrideMaterial: null, background, backgroundNode });
        const painter = new THREE.CubeCamera(0.1, 10, cube);
        blurs.forEach((material, level) => {
          box.material = material;
          painter.activeMipmapLevel = level;
          painter.update(renderer, box as unknown as THREE.Scene);
        });
      }
      for (const used of [colours, nearness, measure, box.geometry, ...blurs]) used.dispose();
    },
  };
}

function gather(colours: THREE.CubeTexture, nearness: THREE.CubeTexture, towards: Direction, level: number): THREE.Node {
  const see = (way: Direction, blur: THREE.Node<'float'> | number) => vec4(cubeTexture(colours, way).level(blur as THREE.Node<'float'>).rgb, cubeTexture(nearness, way).level(blur as THREE.Node<'float'>).r);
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
