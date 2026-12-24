import type * as THREE from 'three/webgpu';
import { materialColor, mix, normalView, positionViewDirection, vec3 } from 'three/tsl';

const FUZZ = 0.45;
const FALL_OFF = 3;

export function addFuzz(material: THREE.MeshStandardNodeMaterial): void {
  const own = vec3((material.colorNode ?? materialColor) as THREE.Node<'vec3'>);
  const outline = normalView.dot(positionViewDirection).abs().oneMinus().pow(FALL_OFF);
  material.colorNode = mix(own, own.clamp(0, 1).sqrt(), outline.mul(FUZZ));
}
