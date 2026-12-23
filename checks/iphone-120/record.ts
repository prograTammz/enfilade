import * as THREE from 'three/webgpu';
import { summariseFrames } from '../measure/frames.ts';
import { createRoomScene } from '../room/scene.ts';
import { createPacer } from './pace.ts';
import type { Job, Recording } from './ways.ts';

const WARM_UP_MS = 3000;
const MOST_FRAMES_WAITING = 3;
const FAST_ENOUGH_TO_BLEND_MS = 10;
const ORANGE = new THREE.Color(0xe67828);
const BLUE = new THREE.Color(0x3c96e6);
const BLEND = ORANGE.clone().lerp(BLUE, 0.5);

function createPatch(x: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial> {
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), new THREE.MeshBasicNodeMaterial({ depthTest: false }));
  patch.material.color.copy(BLEND);
  patch.position.set(x, 0.42, -1);
  patch.renderOrder = 10;
  return patch;
}

export async function record(canvas: HTMLCanvasElement | OffscreenCanvas, job: Job, view: { yaw: number }, onSecond: (left: number) => void): Promise<Recording> {
  const renderer = new THREE.WebGPURenderer({ canvas: canvas as HTMLCanvasElement, antialias: true });
  renderer.setPixelRatio(job.scale);
  renderer.setSize(job.width, job.height, false);
  renderer.shadowMap.enabled = true;
  await renderer.init();
  const { device } = renderer.backend as unknown as { device?: GPUDevice };
  if (!device) throw new Error('WebGPU is not available here');

  const { scene, sun, lamp } = createRoomScene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb09070, 1.2));
  const camera = new THREE.PerspectiveCamera(65, job.width / job.height, 0.05, 50);
  camera.position.set(0.9, 1.6, 1);
  camera.rotation.order = 'YXZ';
  const changing = createPatch(-0.06);
  const steady = createPatch(0.06);
  camera.add(changing, steady);
  scene.add(camera);

  const pace = createPacer(1000 / 120);
  const frameTimesMs: number[] = [];
  const gpuDelaysMs: number[] = [];
  let frame = 0;
  let waiting = 0;
  let skipped = 0;
  let lastMs = 0;
  let recentMs = 100;
  let lastLeft = Infinity;
  const startedMs = performance.now();

  const drawOne = (nowMs: number): boolean => {
    const elapsedMs = nowMs - startedMs - WARM_UP_MS;
    if (lastMs > 0 && nowMs > lastMs) {
      recentMs += (nowMs - lastMs - recentMs) * 0.05;
      if (elapsedMs > 0) frameTimesMs.push(nowMs - lastMs);
    }
    lastMs = nowMs;
    frame += 1;
    changing.material.color.copy(recentMs > FAST_ENOUGH_TO_BLEND_MS ? BLEND : frame % 2 === 0 ? ORANGE : BLUE);
    camera.rotation.y = -2.2 + view.yaw + (nowMs - startedMs) / 12_000;
    renderer.render(scene, camera);
    sun.shadow.autoUpdate = false;
    lamp.shadow.autoUpdate = false;

    waiting += 1;
    const sentMs = performance.now();
    void device.queue.onSubmittedWorkDone().then(() => {
      waiting -= 1;
      if (elapsedMs > 0) gpuDelaysMs.push(performance.now() - sentMs);
    });
    const left = Math.max(Math.ceil(job.seconds - Math.max(elapsedMs, 0) / 1000), 0);
    if (left !== lastLeft) onSecond((lastLeft = left));
    return elapsedMs < job.seconds * 1000;
  };

  await new Promise<void>((resolve, reject) => {
    const guarded = (work: () => void) => (): void => {
      try {
        work();
      } catch (error) {
        reject(error);
      }
    };
    if (job.clock === 'screen') {
      const next = guarded(() => (drawOne(performance.now()) ? requestAnimationFrame(next) : resolve()));
      requestAnimationFrame(next);
      return;
    }
    const soon = new MessageChannel();
    const next = guarded(() => {
      const nowMs = performance.now();
      const { draw, waitMs } = pace.beat(nowMs);
      if (draw && waiting >= MOST_FRAMES_WAITING) skipped += 1;
      else if (draw && !drawOne(nowMs)) return resolve();
      if (waitMs > 2) setTimeout(next, Math.floor(waitMs - 1));
      else soon.port2.postMessage(null);
    });
    soon.port1.onmessage = next;
    next();
  });

  const { longestMs, medianMs } = summariseFrames(frameTimesMs);
  return {
    picture: `${canvas.width}x${canvas.height}`,
    averageFps: Math.round((frameTimesMs.length / frameTimesMs.reduce((sum, ms) => sum + ms, 0)) * 10_000) / 10,
    longestMs,
    medianMs,
    over25Ms: frameTimesMs.filter((ms) => ms > 25).length,
    drawsSkippedBecauseGpuWasBusy: skipped,
    medianGpuDelayMs: gpuDelaysMs.toSorted((a, b) => a - b)[Math.floor(gpuDelaysMs.length / 2)] ?? 0,
    frameTimesMs: frameTimesMs.map((ms) => Math.round(ms * 10) / 10),
  };
}
