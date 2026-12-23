import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { summariseFrames } from '../measure/frames.ts';
import { findGpu } from '../gpu.ts';
import { VIEWS, type View } from './room.ts';
import { createRoomScene } from './scene.ts';

const readout = document.querySelector<HTMLOutputElement>('#readout')!;
const SAMPLES = 60;

/** Picked with ?view=main, window or dark. */
function chosenView(): View {
  const name = new URLSearchParams(location.search).get('view') ?? 'main';
  if (name in VIEWS) return VIEWS[name as keyof typeof VIEWS];
  throw new Error(`Unknown view "${name}". Use one of: ${Object.keys(VIEWS).join(', ')}.`);
}

async function start(): Promise<void> {
  const gpu = await findGpu();
  if (!gpu) throw new Error('This browser has no WebGPU, so the room cannot be drawn.');

  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.AgXToneMapping;
  await renderer.init();
  document.body.append(renderer.domElement);

  const { scene } = createRoomScene();
  // A little even light, so shadowed corners can be seen before the lighting check replaces it.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb09a80, 0.6));

  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 50);
  const view = chosenView();
  camera.position.set(...view.from);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...view.to);
  controls.update();

  const resize = (): void => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  const timer = new THREE.GPUTimer(renderer);
  const cpuMs: number[] = [];
  const gpuMs: number[] = [];

  await renderer.setAnimationLoop(() => {
    const began = performance.now();
    timer.begin();
    renderer.render(scene, camera);
    const timing = timer.end();
    cpuMs.push(performance.now() - began);
    void timing.then((result) => {
      if (result) gpuMs.push(result.delta);
    });

    if (cpuMs.length < SAMPLES) return;
    const cpu = summariseFrames(cpuMs.splice(0)).medianMs;
    const gpuTime = gpuMs.length ? summariseFrames(gpuMs.splice(0)).medianMs : null;
    readout.textContent = `${gpu.name} · CPU ${cpu.toFixed(2)} ms · GPU ${gpuTime === null ? 'not reported' : `${gpuTime.toFixed(2)} ms`}`;
    // The scripts read these, and wait for "ready" before taking a picture.
    Object.assign(document.documentElement.dataset, { ready: 'true', cpuMs: cpu, gpuMs: gpuTime ?? '' });
  });
}

start().catch((error: unknown) => {
  readout.textContent = error instanceof Error ? error.message : String(error);
  throw error;
});
