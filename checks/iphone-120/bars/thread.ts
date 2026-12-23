import * as THREE from 'three/webgpu';
import { createRoomScene } from '../../room/scene.ts';
import { createPacer } from '../pace.ts';
import type { FromBars, ToBars, Trial } from './messages.ts';

const FIELD_OF_VIEW = 65;
const VIEW_HEIGHT = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
const LINES = 5;
const POINTS_PER_SECOND = 420;

const page = self as unknown as { postMessage(message: FromBars): void };
const pacer = createPacer(1000 / 120);
let trial: Trial | null = null;
let frameTimesMs: number[] = [];

function createLane(point: number, y: number): THREE.Group {
  const lane = new THREE.Group();
  const line = new THREE.PlaneGeometry(point * 2, point * 60);
  const material = new THREE.MeshBasicNodeMaterial({ color: 0xd8d8d8, depthTest: false });
  for (let index = 0; index < LINES; index += 1) {
    const mesh = new THREE.Mesh(line, material);
    mesh.position.x = index * point * 8;
    mesh.renderOrder = 11;
    lane.add(mesh);
  }
  lane.position.set(0, y, -1);
  return lane;
}

async function start({ canvas, width, height, scale }: Extract<ToBars, { kind: 'start' }>): Promise<void> {
  const renderer = new THREE.WebGPURenderer({ canvas: canvas as unknown as HTMLCanvasElement, antialias: true });
  renderer.setPixelRatio(scale);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  await renderer.init();

  const { scene, sun, lamp } = createRoomScene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb09070, 1.2));
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, width / height, 0.05, 50);
  camera.position.set(0.9, 1.6, 1);
  camera.rotation.y = -2.2;
  const point = VIEW_HEIGHT / height;
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(point * width * 1.1, point * 200), new THREE.MeshBasicNodeMaterial({ color: 0x141414, depthTest: false }));
  backing.position.set(0, point * 120, -1);
  backing.renderOrder = 10;
  const top = createLane(point, point * 165);
  const bottom = createLane(point, point * 75);
  camera.add(backing, top, bottom);
  scene.add(camera);

  const track = width + LINES * 8 + 20;
  let frame = 0;
  let lastMs = 0;
  const draw = (nowMs: number, atMs: number): void => {
    if (lastMs > 0) frameTimesMs.push(nowMs - lastMs);
    lastMs = nowMs;
    frame += 1;
    const x = (((atMs / 1000) * POINTS_PER_SECOND) % track) - width / 2 - LINES * 8;
    const [full, half] = trial?.fullOnTop === false ? [bottom, top] : [top, bottom];
    full.position.x = x * point;
    if (frame % 2 === 0) half.position.x = x * point;
    top.visible = bottom.visible = trial !== null;
    renderer.render(scene, camera);
    sun.shadow.autoUpdate = false;
    lamp.shadow.autoUpdate = false;
  };

  const soon = new MessageChannel();
  const next = (): void => {
    const nowMs = performance.now();
    const beat = pacer.beat(nowMs);
    if (beat.draw) draw(nowMs, beat.atMs);
    if (beat.waitMs > 2) setTimeout(next, Math.floor(beat.waitMs - 1));
    else soon.port2.postMessage(null);
  };
  soon.port1.onmessage = next;
  next();
  setTimeout(() => page.postMessage({ kind: 'ready' }), 2000);
}

function rest(): void {
  trial = null;
  const total = frameTimesMs.reduce((sum, ms) => sum + ms, 0);
  const drawn = { fps: Math.round((frameTimesMs.length / total) * 10_000) / 10, longestMs: Math.max(...frameTimesMs), over12Ms: frameTimesMs.filter((ms) => ms > 12).length };
  page.postMessage({ kind: 'rested', drawn });
}

addEventListener('message', ({ data }: MessageEvent<ToBars>) => {
  if (data.kind === 'start') start(data).catch((error: unknown) => page.postMessage({ kind: 'failed', reason: String(error) }));
  else if (data.kind === 'screen') {
    if (trial?.locked) pacer.followScreen(data.atMs - performance.timeOrigin);
  } else if (data.kind === 'rest') rest();
  else {
    trial = data.trial;
    frameTimesMs = [];
  }
});
