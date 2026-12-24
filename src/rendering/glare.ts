import * as THREE from 'three/webgpu';
import { atan, cameraProjectionMatrix, cameraViewMatrix, cross, degrees, Fn, int, ivec2, normalize, positionGeometry, smoothstep, textureLoad, textureSize, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Shining } from './lamp-shine.ts';
import { findShine } from './shine.ts';
import type { Colour } from './sights.ts';

export interface Glares {
  readonly parts: readonly THREE.Mesh[];
  seeFrom(eye: Vec3): void;
}

export const ONLY_FOR_THE_EYE = 2;

const WIDEST = 14;
const SHARPEST = 0.6;
const SPREAD = 10;
const LAST = 100;
const [ROOM_BEHIND, STEPS] = [0.06, [-0.7, 0, 0.7]] as const;
const [EDGE_FROM, EDGE_TO] = [0.92, 1] as const;
const TAN = Math.tan((WIDEST * Math.PI) / 180);

type Number = THREE.Node<'float'>;

export const veilAt = (degreesAway: number, light: number, size: number): number => Math.max(SPREAD * light * (1 / (degreesAway ** 2 + size ** 2) - 1 / (WIDEST ** 2 + size ** 2)), 0);

export function createGlares(lamps: readonly Shining[], colourOf: (material: string) => Colour, distances: THREE.Texture): Glares {
  const glares = lamps.map(({ lamp, strength }) => {
    const { at, radius, shades } = lamp;
    const wide = Math.max(radius, ...shades.flatMap(({ positions }) => Array.from({ length: positions.length / 3 }, (_, corner) => Math.hypot(positions[corner * 3]! - at[0], positions[corner * 3 + 2]! - at[2]))));
    const [light, size] = [uniform(new THREE.Vector3()), uniform(1)];
    const place = () => {
      const middle = cameraViewMatrix.mul(vec4(...at, 1)).xyz.toVar();
      const ahead = normalize(middle).toVar();
      const right = normalize(cross(ahead, vec3(0, 1, 0))).toVar();
      return { middle, right, up: cross(right, ahead).toVar(), reach: middle.length().mul(TAN) };
    };
    const shown = Fn(() => {
      const { middle } = place();
      const screen = vec2(textureSize(textureLoad(distances), int(0))).toVar();
      const sum = vec2(0).toVar();
      for (const across of STEPS) for (const up of STEPS) {
        const point = middle.add(vec3(across * wide, up * wide, 0)).toVar();
        const flat = cameraProjectionMatrix.mul(vec4(point, 1)).toVar();
        const spot = flat.xy.div(flat.w.max(1e-4)).toVar();
        const inside = smoothstep(EDGE_FROM, EDGE_TO, spot.abs().x.max(spot.abs().y)).oneMinus();
        const texel = ivec2(spot.mul(vec2(0.5, -0.5)).add(0.5).clamp(0, 0.9999).mul(screen));
        const isFree = textureLoad(distances, texel).y.lessThan(point.z.add(wide + ROOM_BEHIND)).select(1, 0);
        sum.addAssign(vec2(inside.mul(isFree).mul(flat.w.greaterThan(0).select(1, 0)), 1));
      }
      return sum.x.div(sum.y);
    });
    const material = new THREE.NodeMaterial();
    Object.assign(material, { transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
    const visible = varying(shown() as Number);
    const isSeen = light.y.greaterThan(0).select(1, 0);
    material.vertexNode = Fn(() => {
      const { middle, right, up, reach } = place();
      return cameraProjectionMatrix.mul(vec4(middle.add(right.mul(positionGeometry.x).add(up.mul(positionGeometry.y)).mul(reach).mul(isSeen)), 1));
    })();
    const away = degrees(atan(varying(positionGeometry.xy).length().mul(TAN)));
    const fall = away.mul(away).add(size.mul(size)).reciprocal().sub(size.mul(size).add(WIDEST ** 2).reciprocal()).max(0);
    material.fragmentNode = vec4(light.mul(fall).mul(SPREAD).mul(visible), 1);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = LAST;
    mesh.layers.set(ONLY_FOR_THE_EYE);
    return { mesh, light, size, strength, wide, at, shine: findShine(lamp, colourOf) };
  });
  return {
    parts: glares.map(({ mesh }) => mesh),
    seeFrom(eye) {
      for (const { light, size, strength, wide, at, shine } of glares) {
        const [red, green, blue] = shine(eye);
        light.value.set(red, green, blue).multiply(strength.value);
        size.value = Math.max((Math.atan(wide / Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2])) * 180) / Math.PI, SHARPEST);
      }
    },
  };
}
