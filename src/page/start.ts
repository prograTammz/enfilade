import { createDesktopControls } from '../controls/desktop.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { PictureSize, View } from '../rendering/draw.ts';
import { lookFrom, startEngine, type Engine } from '../runtime/engine.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { listenToDesktop } from './listen.ts';

const EYE_HEIGHT = 1.6;
const SHARPEST_SCALE = 2;
const FRAMES_BEFORE_A_PICTURE = 3;

const canvas = document.querySelector('canvas')!;
const message = document.querySelector<HTMLElement>('#message')!;

function say(text: string): void {
  message.textContent = text;
  message.hidden = text === '';
}

function readPlace(query: URLSearchParams, name: string): Vec3 | null {
  const [x, z, height = EYE_HEIGHT] = (query.get(name) ?? '').split(',').filter(Boolean).map(Number);
  return x === undefined || z === undefined ? null : [x, height, z];
}

const measurePage = (): PictureSize => ({ width: innerWidth, height: innerHeight, scale: Math.min(devicePixelRatio, SHARPEST_SCALE) });
const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

async function start(): Promise<void> {
  if (!navigator.gpu) throw new Error('This browser cannot show the home, because it has no WebGPU. Try a current version of Chrome, Edge or Safari.');
  const response = await fetch('/home/home.json');
  if (!response.ok) throw new Error('The home could not be loaded.');
  const { home, problems } = checkHome(await response.text());
  if (!home || problems.length > 0) throw new Error(problems.map(({ item, problem, fix }) => `${item}: ${problem} ${fix}`).join('\n'));

  const engine = await startEngine(canvas, home, measurePage());
  const query = new URLSearchParams(location.search);
  const [from, look] = [readPlace(query, 'from'), readPlace(query, 'look')];
  if (from && look) await holdStill(engine, lookFrom(from, look));
  else walkAround(engine);
  say('');
  document.documentElement.dataset['state'] = 'ready';
}

async function holdStill(engine: Engine, view: View): Promise<void> {
  addEventListener('resize', () => {
    engine.resize(measurePage());
    engine.draw(view);
  });
  for (let frame = 0; frame < FRAMES_BEFORE_A_PICTURE; frame += 1) {
    await nextFrame();
    engine.draw(view);
  }
}

function walkAround(engine: Engine): void {
  const controls = createDesktopControls();
  listenToDesktop(canvas, controls);
  addEventListener('resize', () => engine.resize(measurePage()));
  let before = performance.now();
  const step = (now: number): void => {
    const seconds = Math.max(now - before, 0) / 1000;
    before = now;
    engine.walk(controls.read(seconds), seconds);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

start().catch((error: unknown) => {
  say(error instanceof Error ? error.message : String(error));
  document.documentElement.dataset['state'] = 'failed';
});
