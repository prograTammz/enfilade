import { createDesktopControls } from '../controls/desktop.ts';
import { joinIntents } from '../controls/intent.ts';
import { createTouchControls } from '../controls/touch.ts';
import type { Start } from '../navigation/walker.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { PictureSize, View } from '../rendering/draw.ts';
import { lookFrom, startEngine, type Engine } from '../runtime/engine.ts';
import { createLoading } from '../runtime/loading.ts';
import { listenForUse, listenToDesktop, listenToTouch } from './listen.ts';
import { loadFile, loadHome } from './load.ts';
import { measureSpeed } from './measure.ts';
import { createOverlay } from './overlay.ts';
import { createPanel } from './panel.ts';

const EYE_HEIGHT = 1.6;
const SHARPEST_SCALE = 2;

const canvas = document.querySelector('canvas')!;
const overlay = createOverlay();

function readPlace(query: URLSearchParams, name: string): Vec3 | null {
  const [x, z, height = EYE_HEIGHT] = (query.get(name) ?? '').split(',').filter(Boolean).map(Number);
  return x === undefined || z === undefined ? null : [x, height, z];
}

const measurePage = (): PictureSize => ({ width: canvas.clientWidth, height: canvas.clientHeight, scale: Math.min(devicePixelRatio, SHARPEST_SCALE) });
const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

async function holdStill(engine: Engine, view: View, openDoors: readonly string[]): Promise<void> {
  const drawUntilSharp = async (): Promise<void> => {
    do await nextFrame();
    while (engine.draw(view, openDoors));
  };
  addEventListener('resize', () => {
    engine.resize(measurePage());
    void drawUntilSharp();
  });
  await drawUntilSharp();
  document.querySelector('#cover')!.remove();
}

const writeStand = ({ place, yaw, pitch = 0 }: Start): string => [...place, yaw, pitch].map((part) => part.toFixed(5)).join();

function readStand(query: URLSearchParams): Start | null {
  const [x, z, yaw = 0, pitch = 0] = (query.get('stand') ?? '').split(',').filter(Boolean).map(Number);
  return x === undefined || z === undefined ? null : { place: [x, z], yaw, pitch };
}

function walkAround(engine: Engine, times: readonly string[], isBack: boolean): void {
  const [desktop, touch] = [createDesktopControls(), createTouchControls()];
  listenToDesktop(canvas, desktop);
  listenToTouch(canvas, touch);
  addEventListener('resize', () => engine.resize(measurePage()));
  const panel = createPanel({
    times,
    time: engine.time,
    switches: () => engine.switches,
    chooseTime: (time) => location.replace(`?${new URLSearchParams({ time, stand: writeStand(engine.stand) })}`),
    turnSwitch(id) {
      engine.turnSwitch(id);
      panel.refresh();
    },
    opened: overlay.hideGuide,
  });
  overlay.offerHelp(panel.isNeeded, () => panel.show(false));
  if (isBack) panel.show(true);
  const thenRefresh = <Given extends readonly number[]>(use: (...given: Given) => void) => (...given: Given): void => {
    use(...given);
    panel.refresh();
  };
  listenForUse(canvas, document.querySelector<HTMLElement>('#use')!, thenRefresh(engine.useAhead), thenRefresh(engine.useAt));
  overlay.lift();
  let hasMoved = false;
  let before = performance.now();
  const step = (now: number): void => {
    const seconds = Math.max(now - before, 0) / 1000;
    before = now;
    const intent = joinIntents(desktop.read(seconds), touch.read(seconds));
    engine.walk(intent, seconds);
    overlay.drawStick(touch.stick);
    overlay.offerUse(engine.ahead);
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
  const query = new URLSearchParams(location.search);
  const stand = readStand(query);
  const engine = await loading.run('engine', (tell) => startEngine(canvas, home, measurePage(), loadFile, tell, { hasContactShading: query.get('contact') !== 'off', ...(query.has('time') ? { time: query.get('time')! } : {}), ...(stand ? { stand } : {}) }));
  const [from, look] = [readPlace(query, 'from'), readPlace(query, 'look')];
  if (query.has('speed')) await showSpeed(engine);
  else if (from && look) await holdStill(engine, lookFrom(from, look), (query.get('open') ?? '').split(','));
  else walkAround(engine, home.times.map(({ id }) => id), stand !== null);
  document.documentElement.dataset['state'] = 'ready';
}

start().catch((error: unknown) => {
  overlay.fail(error instanceof Error ? error.message : String(error));
  document.documentElement.dataset['state'] = 'failed';
});
