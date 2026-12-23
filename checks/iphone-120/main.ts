import { note, noteGpu, watchForErrors } from '../phone/log.ts';
import { record } from './record.ts';
import { WAYS, type FromThread, type Job, type Recording, type ToThread, type Way } from './ways.ts';

const FAST_ENOUGH_TO_ASK_FPS = 100;
const DEGREES_PER_POINT = 0.25;

const message = document.querySelector<HTMLElement>('#message')!;
const buttons = document.querySelector<HTMLElement>('#buttons')!;
const stage = document.querySelector<HTMLElement>('#stage')!;
const scroller = document.querySelector<HTMLElement>('#scroller')!;
const query = new URLSearchParams(location.search);
const seconds = Number(query.get('seconds') ?? 60);
const by = query.get('by') ?? 'iphone';
const unattended = query.has('unattended');

const view = { yaw: 0 };
const touch = { moves: 0, heldMs: 0, downAtMs: 0, x: 0 };
let tellThread: (yaw: number) => void = () => {};

stage.addEventListener('pointerdown', (event) => {
  touch.x = event.clientX;
  touch.downAtMs = performance.now();
});
stage.addEventListener('pointermove', (event) => {
  if (touch.downAtMs === 0) return;
  view.yaw += ((event.clientX - touch.x) * DEGREES_PER_POINT * Math.PI) / 180;
  touch.x = event.clientX;
  touch.moves += 1;
  tellThread(view.yaw);
});
for (const name of ['pointerup', 'pointercancel'] as const) {
  stage.addEventListener(name, () => {
    if (touch.downAtMs > 0) touch.heldMs += performance.now() - touch.downAtMs;
    touch.downAtMs = 0;
  });
}

function choose(...labels: readonly string[]): Promise<string> {
  return new Promise((resolve) => {
    buttons.replaceChildren(
      ...labels.map((label) => {
        const button = document.createElement('button');
        button.textContent = label;
        button.addEventListener('click', () => {
          buttons.replaceChildren();
          resolve(label);
        });
        return button;
      }),
    );
  });
}

function keepScrolling(): () => void {
  scroller.hidden = false;
  let down = false;
  const move = (): void => {
    down = !down;
    scroller.scrollTo({ top: down ? 4000 : 0, behavior: 'smooth' });
  };
  move();
  const timer = setInterval(move, 300);
  return () => {
    clearInterval(timer);
    scroller.hidden = true;
  };
}

function runOnThread(canvas: HTMLCanvasElement, job: Job, onSecond: (left: number) => void): Promise<Recording> {
  const thread = new Worker(new URL('./thread.ts', import.meta.url), { type: 'module' });
  const send = (data: ToThread, moved: Transferable[] = []): void => thread.postMessage(data, moved);
  const offscreen = canvas.transferControlToOffscreen();
  return new Promise<Recording>((resolve, reject) => {
    thread.addEventListener('error', (event) => reject(new Error(event.message || 'The background thread did not start')));
    thread.addEventListener('message', ({ data }: MessageEvent<FromThread>) => {
      if (data.kind === 'second') onSecond(data.left);
      else if (data.kind === 'done') resolve(data.recording);
      else reject(new Error(data.reason));
    });
    tellThread = (yaw) => send({ kind: 'turn', yaw });
    send({ kind: 'start', canvas: offscreen, job }, [offscreen]);
  }).finally(() => {
    tellThread = () => {};
    thread.terminate();
  });
}

async function runWay(way: Way, number: number): Promise<void> {
  const canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  Object.assign(touch, { moves: 0, heldMs: 0, downAtMs: 0 });
  const job: Job = { width: innerWidth, height: innerHeight, scale: Math.min(devicePixelRatio, 2), seconds, clock: way.clock };
  const onSecond = (left: number): void => {
    message.textContent = `Test ${number} of ${WAYS.length}, ${left} s left. Keep turning the view with one finger, and watch the two small squares.`;
  };
  const stopScrolling = way.keepsScrolling ? keepScrolling() : () => {};
  const about = { way: way.id, seconds, browser: navigator.userAgent, date: new Date().toISOString() };
  let result: object;
  try {
    const recording = await (way.thread ? runOnThread(canvas, job, onSecond) : record(canvas, job, view, onSecond));
    const held = touch.heldMs + (touch.downAtMs > 0 ? performance.now() - touch.downAtMs : 0);
    let squares = 'not asked, because it drew too slowly to tell';
    if (recording.averageFps > FAST_ENOUGH_TO_ASK_FPS && !unattended) {
      message.textContent = 'What did the two small squares look like during most of that test?';
      squares = await choose('Both the same colour', 'One was orange, blue or flickering', 'I did not notice');
    }
    result = { ...about, squares, touchMovesPerSecond: held > 0 ? Math.round((touch.moves / held) * 1000) : null, ...recording };
  } catch (error) {
    result = { ...about, failed: error instanceof Error ? error.message : String(error) };
    note(`${way.id} failed: ${String(error)}`);
  }
  stopScrolling();
  await fetch(`/report/${by}-120-${way.id}`, { method: 'POST', body: JSON.stringify(result) });
}

watchForErrors((text) => note(text));
await noteGpu();
message.textContent = 'Four one-minute tests. Turn Low Power Mode off, and hold the phone upright. Two small squares sit near the top of the picture: watch whether they look the same.';
if (!unattended) await choose('Start');
await navigator.wakeLock?.request('screen').catch(() => {});
for (const [index, way] of WAYS.entries()) await runWay(way, index + 1);
await fetch(`/report/${by}-120-finished`, { method: 'POST', body: JSON.stringify({ ways: WAYS.map((way) => way.id) }) });
message.textContent = 'All done, and the laptop has the results. You can close this page.';
