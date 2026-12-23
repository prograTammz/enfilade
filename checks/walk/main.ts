import { bakeBuildingOnly } from '../light/probes.ts';
import { createStage } from '../light/stage.ts';
import { summariseFrames } from '../measure/frames.ts';
import { SOLIDS, VIEWS } from '../room/room.ts';
import { createInput } from './input.ts';
import { createPerson } from './person.ts';
import { createWalker } from './world.ts';

const readout = document.querySelector('#readout')!;
const HELP = matchMedia('(any-pointer: coarse)').matches
  ? 'Drag to look. Use the stick to walk.'
  : 'Drag to look. W A S D or the arrow keys to walk, Shift to hurry.';

async function start(): Promise<void> {
  const [stage, walker] = await Promise.all([createStage(Math.min(devicePixelRatio, 2)), createWalker(SOLIDS)]);
  const lighting = bakeBuildingOnly(stage);
  const { from, to } = VIEWS.main;
  const facing = Math.atan2(from[0] - to[0], from[2] - to[2]);
  const person = createPerson(walker, stage.camera, { x: from[0], z: from[2], facing });
  const input = createInput(stage.renderer.domElement, document.querySelector('#stick')!);

  let last = performance.now();
  let frames: number[] = [];
  let shownAt = last;
  await stage.renderer.setAnimationLoop((now) => {
    const seconds = Math.max(now - last, 0) / 1000;
    last = now;
    person.update(input.read(seconds), seconds);
    lighting.update();
    lighting.render();
    if (!lighting.done) return;

    frames.push(seconds * 1000);
    if (now - shownAt < 1000) return;
    const { medianMs, longestMs } = summariseFrames(frames);
    readout.textContent = `${HELP}\n${Math.round(1000 / medianMs)} fps, longest frame ${longestMs.toFixed(0)} ms`;
    document.documentElement.dataset.ready = 'true';
    frames = [];
    shownAt = now;
  });
}

start().catch((error: unknown) => {
  readout.textContent = error instanceof Error ? error.message : String(error);
  throw error;
});
