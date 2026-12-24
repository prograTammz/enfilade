import type * as THREE from 'three/webgpu';

export function drawPlainly(scene: THREE.Scene, material: THREE.Material, draw: () => void): void {
  const { background, backgroundNode } = scene;
  Object.assign(scene, { overrideMaterial: material, background: null, backgroundNode: null });
  try {
    draw();
  } finally {
    Object.assign(scene, { overrideMaterial: null, background, backgroundNode });
  }
}
