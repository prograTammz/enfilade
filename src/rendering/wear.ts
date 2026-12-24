import * as THREE from 'three/webgpu';
import { float, texture, uv, vec2, vec3 } from 'three/tsl';
import { drawWear, WEAR_SIDE } from './wear-picture.ts';

type Float = THREE.Node<'float'>;

export interface Wear {
  readonly stain: Float;
  readonly dullness: Float;
  readonly lean: THREE.Node<'vec2'>;
}

export type FindWear = (amount: number) => Wear;

const [WIDE, NARROW, FINE] = [3.7, 1.3, 0.09];
const TURN = [0.8, 0.6] as const;
const [STAINED, SPECKLED, DULLED, ROUGHENED, LEANING] = [0.16, 0.1, 0.9, 0.5, 0.35];

export function createWear(): FindWear {
  const picture = new THREE.DataTexture(drawWear(), WEAR_SIDE, WEAR_SIDE, THREE.RGBAFormat, THREE.UnsignedByteType);
  [picture.wrapS, picture.wrapT] = [THREE.RepeatWrapping, THREE.RepeatWrapping];
  [picture.minFilter, picture.magFilter] = [THREE.LinearMipmapLinearFilter, THREE.LinearFilter];
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  const place = uv();
  const turned = vec2(place.x.mul(TURN[0]).sub(place.y.mul(TURN[1])), place.x.mul(TURN[1]).add(place.y.mul(TURN[0])));
  const read = (at: THREE.Node<'vec2'>) => texture(picture, at).mul(2).sub(1);
  const [wide, narrow, fine] = [read(place.div(WIDE)).a, read(turned.div(NARROW)).a, read(turned.div(FINE)).toVar()];
  return (amount) => ({
    stain: float(1).add(wide.add(narrow.mul(0.5)).mul(STAINED * amount)).add(fine.r.mul(SPECKLED * amount)),
    dullness: float(1).add(narrow.add(wide.mul(0.5)).mul(DULLED * amount)).add(fine.r.mul(ROUGHENED * amount)).max(0.2),
    lean: fine.gb.mul(LEANING * amount),
  });
}

export const leanBy = (relief: THREE.Node<'vec3'>, lean: THREE.Node<'vec2'>): THREE.Node<'vec3'> => {
  const facing = relief.mul(2).sub(1);
  return vec3(facing.xy.add(lean), facing.z).normalize().mul(0.5).add(0.5);
};
