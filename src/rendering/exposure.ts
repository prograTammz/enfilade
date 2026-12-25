import * as THREE from 'three/webgpu';
import { agxToneMapping, luminance, mix, saturation, uniform, vec3 } from 'three/tsl';
import type { Colour } from './eye.ts';

type Light = THREE.Node<'vec3'>;

const CONTRAST = 1.25;
const COLOURFULNESS = 1.05;
const OWN_COLOUR = 0.8;
const FILLING = 0.6;
const TINY = 0.00001;

function keepColour(seen: Light, film: Light): Light {
  const brightness = luminance(film);
  const filled = seen.max(0).mul(-FILLING).exp().oneMinus() as Light;
  const own = filled.mul(brightness.div(luminance(filled).max(TINY)));
  const strongest = own.r.max(own.g).max(own.b);
  const tooStrong = strongest.sub(1).div(strongest.sub(brightness).max(TINY)).clamp();
  return mix(film, mix(own, vec3(brightness), tooStrong), OWN_COLOUR) as Light;
}

export function balanceBrightness(renderer: THREE.WebGPURenderer): (gain: Colour) => void {
  const gain = uniform(new THREE.Vector3(1, 1, 1));
  const balance = (colour: THREE.Node, exposure: THREE.Node): THREE.Node => {
    const seen = vec3(colour as Light).mul(gain);
    const film = vec3(agxToneMapping(seen, exposure as THREE.Node<'float'>) as Light);
    return saturation(keepColour(seen.mul(exposure as THREE.Node<'float'>) as Light, film).pow(CONTRAST), COLOURFULNESS);
  };
  renderer.library.addToneMapping(balance, THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
  return (wanted) => void gain.value.set(...wanted);
}
