import { createDesktopControls } from '../controls/desktop.ts';
import { joinIntents } from '../controls/intent.ts';
import { createTouchControls } from '../controls/touch.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { PictureSize, View } from '../rendering/draw.ts';
import { lookFrom, startEngine, type Engine } from '../runtime/engine.ts';
import { createLoading } from '../runtime/loading.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import type { Home } from '../scene-contract/home.ts';
import { listenForDoors, listenToDesktop, listenToTouch } from './listen.ts';
import { measureSpeed } from './measure.ts';
import { createOverlay } from './overlay.ts';

const HOME_FILE = 'home.json';
const EYE_HEIGHT = 1.6;
const SHARPEST_SCALE = 2;
const FRAMES_BEFORE_A_PICTURE = 3;

const canvas = document.querySelector('canvas')!;
const overlay = createOverlay();

function readPlace(query: URLSearchParams, name: string): Vec3 | null {
  const [x, z, height = EYE_HEIGHT] = (query.get(name) ?? '').split(',').filter(Boolean).map(Number);
  return x === undefined || z === undefined ? null : [x, height, z];
}

const measurePage = (): PictureSize => ({ width: canvas.clientWidth, height: canvas.clientHeight, scale: Math.min(devicePixelRatio, SHARPEST_SCALE) });
const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

async function loadFile(path: string): Promise<Blob> {
  const response = await fetch(`/home/${path}`);
  if (!response.ok) throw new Error(path === HOME_FILE ? 'The home could not be loaded.' : `A picture of this home could not be loaded: ${path}.`);
  return response.blob();
}

async function loadHome(): Promise<Home> {
  const { home, problems } = checkHome(await (await loadFile(HOME_FILE)).text());
  if (!home || problems.length > 0) throw new Error(problems.map(({ item, problem, fix }) => `${item}: ${problem} ${fix}`).join('\n'));
  return home;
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
  document.querySelector('#cover')!.remove();
}

function walkAround(engine: Engine): void {
  const [desktop, touch] = [createDesktopControls(), createTouchControls()];
  listenToDesktop(canvas, desktop);
  listenToTouch(canvas, touch);
  listenForDoors(canvas, document.querySelector<HTMLElement>('#door')!, engine.useDoorAhead, engine.useDoorAt);
  addEventListener('resize', () => engine.resize(measurePage()));
  overlay.offerHelp();
  overlay.lift();
  let hasMoved = false;
  let before = performance.now();
  const step = (now: number): void => {
    const seconds = Math.max(now - before, 0) / 1000;
    before = now;
    const intent = joinIntents(desktop.read(seconds), touch.read(seconds));
    engine.walk(intent, seconds);
    overlay.drawStick(touch.stick);
    overlay.offerDoor(engine.doorAhead);
    if (!hasMoved && (intent.forward || intent.right)) {
      hasMoved = true;
      overlay.hideGuide();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function showSpeed(engine: Engine): Promise<void> {
  addEventListener('resize', () => engine.resize(measurePage()));
  overlay.lift();
  const { pictures, perSecond, longestMs, late, workMs, longestWorkMs } = await measureSpeed(engine);
  const { width, height, scale } = measurePage();
  overlay.tellResult(`${perSecond} pictures a second\nLongest wait: ${longestMs} ms\nLate: ${late} of ${pictures}\nOur own work: ${workMs} ms per picture, ${longestWorkMs} ms at most\nSize: ${Math.round(width * scale)} x ${Math.round(height * scale)}`);
}

async function start(): Promise<void> {
  if (!navigator.gpu) throw new Error('This browser cannot show the home, because it has no WebGPU. Try a current version of Chrome, Edge or Safari.');
  const loading = createLoading({ home: 1, engine: 9 }, overlay.tell);
  const home = await loading.run('home', loadHome);
  const engine = await loading.run('engine', (tell) => startEngine(canvas, home, measurePage(), loadFile, tell));
  const query = new URLSearchParams(location.search);
  const [from, look] = [readPlace(query, 'from'), readPlace(query, 'look')];
  if (query.has('speed')) await showSpeed(engine);
  else if (from && look) await holdStill(engine, lookFrom(from, look));
  else walkAround(engine);
  document.documentElement.dataset['state'] = 'ready';
}

start().catch((error: unknown) => {
  overlay.fail(error instanceof Error ? error.message : String(error));
  document.documentElement.dataset['state'] = 'failed';
});
