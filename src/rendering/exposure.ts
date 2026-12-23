import * as THREE from 'three/webgpu';

const EXPOSURE = 1;

export function balanceBrightness(renderer: THREE.WebGPURenderer): void {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
}
