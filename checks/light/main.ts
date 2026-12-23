import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { findGpu } from '../gpu.ts';
import { summariseFrames, type FrameSummary } from '../measure/frames.ts';
import type { Image } from '../measure/images.ts';
import { measureSettling, type Settling } from '../measure/settle.ts';
import { VIEWS } from '../room/room.ts';
import { createRoomScene } from '../room/scene.ts';
import { bakeEverything } from './bake.ts';
import { SKY_COLOUR, type LightingMethod, type Stage } from './method.ts';
import { bakeBuildingOnly } from './probes.ts';
import { liveVoxels } from './voxels.ts';

const METHODS: Readonly<Record<string, (stage: Stage) => LightingMethod>> = {
  a: (stage) => bakeEverything(stage),
  'a-shipped': (stage) => bakeEverything(stage, { spread: false, raysPerFrame: 8 }),
  b: bakeBuildingOnly,
  c: liveVoxels,
  reference: (stage) => bakeEverything(stage, { rays: 4096, raysPerFrame: 32, solver: { cacheSamples: 256, cacheSize: 512 } }),
};

/** Longer than the 2 seconds a method is allowed, so a late change still shows. */
const RECORD_MS = 3000;
const CAPTURE_EVERY_MS = 50;

export interface MoveResult extends Settling {
  readonly frames: FrameSummary;
}

declare global {
  interface Window {
    lightCheck: {
      look(view: keyof typeof VIEWS): Promise<void>;
      moveSofa(): Promise<void>;
      measureMove(): Promise<MoveResult>;
    };
  }
}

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

async function start(): Promise<void> {
  const query = new URLSearchParams(location.search);
  const create = METHODS[query.get('method') ?? 'a'];
  if (!create) throw new Error(`Unknown method. Use one of: ${Object.keys(METHODS).join(', ')}.`);
  if (!(await findGpu())) throw new Error('This browser has no WebGPU, so the room cannot be drawn.');

  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.6;
  await renderer.init();
  document.body.append(renderer.domElement);

  const room = createRoomScene();
  room.scene.background = createSky();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 50);
  const controls = new OrbitControls(camera, renderer.domElement);
  // Checks run in a visible window, where a stray scroll would move the camera and spoil the result.
  controls.enabled = !query.has('still');
  const resize = (): void => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  const sofa = room.meshes.get('sofa')!;
  const method = create({ ...room, renderer, camera });
  let sofaMoved = false;
  let lastFrame = performance.now();
  let afterFrame: ((now: number) => void) | null = null;

  const until = (condition: () => boolean): Promise<void> =>
    new Promise((resolve) => {
      afterFrame = () => {
        if (!condition()) return;
        afterFrame = null;
        resolve();
      };
    });

  const moveSofa = (): void => {
    sofa.position.x += sofaMoved ? -1 : 1;
    sofaMoved = !sofaMoved;
    method.moved();
  };

  const capture = (): Promise<ImageBitmap> =>
    createImageBitmap(renderer.domElement, { resizeWidth: 480, resizeHeight: 270 });

  const readPixels = async (bitmap: Promise<ImageBitmap>): Promise<Image> => {
    const context = new OffscreenCanvas(480, 270).getContext('2d', { willReadFrequently: true })!;
    context.drawImage(await bitmap, 0, 0);
    return context.getImageData(0, 0, 480, 270);
  };

  async function measureMove(): Promise<MoveResult> {
    let before: Promise<ImageBitmap> | undefined;
    await until(() => {
      if (method.done) before = capture();
      return method.done;
    });

    const intervals: number[] = [];
    const captures: { atMs: number; bitmap: Promise<ImageBitmap> }[] = [];
    let previous = lastFrame;
    const movedAt = performance.now();
    moveSofa();
    await until(() => {
      intervals.push(lastFrame - previous);
      previous = lastFrame;
      const atMs = performance.now() - movedAt;
      if (atMs >= captures.length * CAPTURE_EVERY_MS) captures.push({ atMs, bitmap: capture() });
      return atMs >= RECORD_MS && method.done;
    });

    const samples = [];
    for (const { atMs, bitmap } of captures) samples.push({ atMs, picture: await readPixels(bitmap) });
    return { ...measureSettling(await readPixels(before!), samples), frames: summariseFrames(intervals) };
  }

  const look = (view: keyof typeof VIEWS): void => {
    camera.position.set(...VIEWS[view].from);
    controls.target.set(...VIEWS[view].to);
    controls.update();
  };
  look('main');

  /** Long enough for methods that blend several frames together. */
  const afterFrames = (count: number): Promise<void> => until(() => count-- <= 0 && method.done);

  window.lightCheck = {
    look: (view) => (look(view), afterFrames(60)),
    moveSofa: () => (moveSofa(), afterFrames(60)),
    measureMove,
  };
  document.querySelector('#move')!.addEventListener('click', moveSofa);

  await renderer.setAnimationLoop((now) => {
    method.update();
    lastFrame = now;
    method.render();
    afterFrame?.(now);
    if (method.done) document.documentElement.dataset.ready = 'true';
  });
}

start().catch((error: unknown) => {
  document.querySelector('#problem')!.textContent = error instanceof Error ? error.message : String(error);
  throw error;
});
