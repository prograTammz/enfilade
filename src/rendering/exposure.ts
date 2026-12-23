import * as THREE from 'three/webgpu';
import { agxToneMapping, saturation, uniform, vec3 } from 'three/tsl';
import type { Colour } from './eye.ts';

const CONTRAST = 1.25;
const COLOURFULNESS = 1.05;

export function balanceBrightness(renderer: THREE.WebGPURenderer): (gain: Colour) => void {
  const gain = uniform(new THREE.Vector3(1, 1, 1));
  const balance = (colour: THREE.Node, exposure: THREE.Node): THREE.Node => {
    const film = agxToneMapping(vec3(colour as THREE.Node<'vec3'>).mul(gain), exposure as THREE.Node<'float'>) as THREE.Node<'vec3'>;
    return saturation(vec3(film).pow(CONTRAST), COLOURFULNESS);
  };
  renderer.library.addToneMapping(balance, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
  return (wanted) => void gain.value.set(...wanted);
}
