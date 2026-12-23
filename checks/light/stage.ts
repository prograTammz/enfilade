import * as THREE from 'three/webgpu';
import { findGpu } from '../gpu.ts';
import { createRoomScene } from '../room/scene.ts';
import { SKY_COLOUR, type Stage } from './method.ts';

const FIELD_OF_VIEW = 65;
/** On an upright phone the usual view would be a narrow slit, so it widens to show at least this much across. */
const NARROWEST_ACROSS = 55;

/** A plain sky as a panorama, because the baker ignores background colours. */
function createSky(): THREE.DataTexture {
  const [width, height] = [64, 32];
  const { r, g, b } = new THREE.Color(SKY_COLOUR);
  const data = new Float32Array(Array.from({ length: width * height }, () => [r, g, b, 1]).flat());
  const sky = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.needsUpdate = true;
  return sky;
}

function fieldOfView(aspect: number): number {
  const across = Math.tan(THREE.MathUtils.degToRad(NARROWEST_ACROSS / 2));
  return Math.max(FIELD_OF_VIEW, 2 * THREE.MathUtils.radToDeg(Math.atan(across / aspect)));
}

/** The room, ready to draw and filling the window. Outside a browser there is no page, so a canvas has to be given. */
export async function createStage(pixelRatio = 1, canvas?: HTMLCanvasElement): Promise<Stage> {
  if (!(await findGpu())) throw new Error('This browser has no WebGPU, so the room cannot be drawn.');

  const renderer = new THREE.WebGPURenderer({ antialias: true, ...(canvas && { canvas }) });
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.6;
  await renderer.init();
  if (!canvas) document.body.append(renderer.domElement);

  const room = createRoomScene();
  room.scene.background = createSky();
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 50);
  const resize = (): void => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = fieldOfView(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();
  return { ...room, renderer, camera };
}
