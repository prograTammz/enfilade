import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function openModel(file: Uint8Array<ArrayBuffer>): Promise<readonly THREE.Mesh[]> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer, '');
  scene.updateMatrixWorld(true);
  const parts: THREE.Mesh[] = [];
  scene.traverse((part) => void (part instanceof THREE.Mesh && parts.push(part)));
  return parts;
}
