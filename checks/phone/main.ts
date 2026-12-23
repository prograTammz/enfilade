import { bakeBuildingOnly } from '../light/probes.ts';
import { createStage } from '../light/stage.ts';
import { SOLIDS } from '../room/room.ts';
import { createPerson, STILL } from '../walk/person.ts';
import { createWalker } from '../walk/world.ts';
import { note, noteGpu, watchForErrors } from './log.ts';
import { judge, RUN_SECONDS } from './report.ts';
import { createTour, START } from './tour.ts';

const SAVE_EVERY_MS = 10_000;
/** Frames longer than this are listed with how long our own code took, to tell our work from the phone's. */
const NOTABLE_MS = 25;
/** Set while a run is going, so a page that crashed and reloaded can tell. */
const RUNNING = 'phone-check-running';

const message = document.querySelector<HTMLElement>('#message')!;
const button = document.querySelector<HTMLButtonElement>('#start')!;
const query = new URLSearchParams(location.search);
const scale = Number(query.get('scale') ?? 2);
const reportName = `phone-scale-${String(scale).replace('.', '-')}`;

const send = (body: object): Promise<Response> => fetch(`/report/${reportName}`, { method: 'POST', body: JSON.stringify(body) });

watchForErrors((text) => (message.textContent = `Something went wrong, and the laptop has been told: ${text.slice(0, 200)}`));

async function start(): Promise<void> {
  await noteGpu();
  if (localStorage.getItem(RUNNING)) {
    localStorage.removeItem(RUNNING);
    await send({ finished: true, passed: false, reloads: 1, scale, browser: navigator.userAgent });
    message.textContent = 'The page reloaded during the last run, so that run failed. The laptop has been told.';
  }

  const [stage, walker] = await Promise.all([createStage(Math.min(devicePixelRatio, scale)), createWalker(SOLIDS)]);
  const { renderer, camera } = stage;
  note(`room ready, picture ${renderer.domElement.width}x${renderer.domElement.height}`);
  const lighting = bakeBuildingOnly(stage);
  const person = createPerson(walker, camera, START);
  const tour = createTour(camera);

  let framesDrawn = 0;
  let offered = false;
  let frameTimesMs: number[] | null = null;
  let hiddenDuringRun = false;
  let recordedMs = 0;
  let savedMs = 0;
  let ourCodeMs = 0;
  let slowFrames: { atSeconds: number; ms: number; ourCodeMs: number }[] = [];
  let last = performance.now();
  addEventListener('visibilitychange', () => (hiddenDuringRun ||= frameTimesMs !== null && document.hidden));

  const about = { scale, browser: navigator.userAgent, date: new Date().toISOString() };
  const sendResults = (recording: readonly number[]): Promise<Response> =>
    send({
      ...about,
      finished: true,
      picture: `${renderer.domElement.width}x${renderer.domElement.height}`,
      hiddenDuringRun,
      reloads: 0,
      ...judge({ frameTimesMs: recording, reloads: 0 }),
      slowFrames,
      frameTimesMs: recording.map((ms) => Math.round(ms * 10) / 10),
    });

  button.addEventListener('click', async () => {
    button.hidden = true;
    // Keeps the screen on. Without it the phone would dim and pause the test.
    await navigator.wakeLock?.request('screen').catch(() => {});
    localStorage.setItem(RUNNING, 'yes');
    hiddenDuringRun = false;
    recordedMs = 0;
    savedMs = 0;
    slowFrames = [];
    last = performance.now();
    frameTimesMs = [];
  });

  await renderer.setAnimationLoop((now) => {
    const ms = Math.max(now - last, 0);
    last = now;
    const startedAt = performance.now();
    const previousCodeMs = ourCodeMs;
    person.update(frameTimesMs ? tour(ms / 1000) : STILL, ms / 1000);
    lighting.update();
    lighting.render();
    ourCodeMs = performance.now() - startedAt;
    framesDrawn += 1;
    if (!frameTimesMs) {
      if (!lighting.done && framesDrawn % 20 === 0) {
        note(`lighting, frame ${framesDrawn}`);
        if (message.textContent!.startsWith('Lighting')) message.textContent = `Lighting the room… step ${framesDrawn} of about 310`;
      }
      if (lighting.done && !offered) {
        offered = true;
        message.textContent = `Hold the phone upright, with Low Power Mode off. ${message.textContent!.startsWith('The page') ? message.textContent : ''}`;
        button.hidden = false;
        note(`lit after ${framesDrawn} frames`);
      }
      return;
    }

    if (ms > 0) frameTimesMs.push(ms);
    recordedMs += ms;
    if (ms > NOTABLE_MS) slowFrames.push({ atSeconds: Math.round(recordedMs / 100) / 10, ms: Math.round(ms), ourCodeMs: Math.round(previousCodeMs) });
    const left = Math.max(RUN_SECONDS - Math.floor(recordedMs / 1000), 0);
    const text = `Testing. Leave the phone alone for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (message.textContent !== text) message.textContent = text;
    if (left === 0) {
      const { passed, firstHalfMinuteFps, lastHalfMinuteFps } = judge({ frameTimesMs, reloads: 0 });
      message.textContent = `${passed ? 'Passed' : 'Failed'}: ${Math.round(firstHalfMinuteFps)} fps at the start, ${Math.round(lastHalfMinuteFps)} at the end. Sending…`;
      sendResults(frameTimesMs).then(
        () => (message.textContent = message.textContent!.replace('Sending…', 'Sent to the laptop. You can close this page.')),
        () => (message.textContent = message.textContent!.replace('Sending…', 'The laptop did not answer, so please tell Claude these numbers.')),
      );
      localStorage.removeItem(RUNNING);
      frameTimesMs = null;
    } else if (recordedMs - savedMs > SAVE_EVERY_MS) {
      savedMs = recordedMs;
      // Kept tiny, because working out the results here could cause a slow frame of its own.
      send({ ...about, finished: false, secondsSoFar: Math.round(recordedMs / 1000), frames: frameTimesMs.length }).catch(() => {});
    }
  });
}

start().catch((error: unknown) => {
  message.textContent = error instanceof Error ? error.message : String(error);
  throw error;
});
