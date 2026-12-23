import * as THREE from 'three/webgpu';
import { agxToneMapping, uniform, vec3 } from 'three/tsl';
import type { Colour } from './eye.ts';

export function balanceBrightness(renderer: THREE.WebGPURenderer): (gain: Colour) => void {
  const gain = uniform(new THREE.Vector3(1, 1, 1));
  const balance = (colour: THREE.Node, exposure: THREE.Node): THREE.Node => agxToneMapping(vec3(colour as THREE.Node<'vec3'>).mul(gain), exposure as THREE.Node<'float'>);
  renderer.library.addToneMapping(balance, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
  return (wanted) => void gain.value.set(...wanted);
}
