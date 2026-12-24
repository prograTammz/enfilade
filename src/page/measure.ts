import { STILL, type Intent } from '../controls/intent.ts';
import type { Engine } from '../runtime/engine.ts';
import { summarizeSpeed, type Speed } from '../runtime/speed.ts';

const WARM_UP_SECONDS = 2;
const WALK_SECONDS = 20;
const DOOR_EVERY_SECONDS = 1.5;

function wander(time: number): Intent {
  return { ...STILL, forward: 1, turn: 0.9 * Math.cos(time * 0.7) + 0.35, tilt: 0.15 * Math.cos(time) };
}

export function measureSpeed(engine: Engine): Promise<Speed> {
  return new Promise((resolve) => {
    const [gaps, work]: [number[], number[]] = [[], []];
    let first = 0;
    let before = 0;
    let doorAt = 0;
    const step = (now: number): void => {
      first ||= now;
      const time = (now - first) / 1000;
      const seconds = before ? (now - before) / 1000 : 0;
      if (time > WARM_UP_SECONDS + WALK_SECONDS) {
        resolve(summarizeSpeed(gaps, work));
        return;
      }
      const start = performance.now();
      if (time > doorAt && engine.ahead?.kind === 'door') {
        engine.useAhead();
        doorAt = time + DOOR_EVERY_SECONDS;
      }
      const { turn, tilt, ...walk } = wander(time);
      engine.walk({ ...walk, turn: turn * seconds, tilt: tilt * seconds }, seconds);
      if (time > WARM_UP_SECONDS) {
        gaps.push(now - before);
        work.push(performance.now() - start);
      }
      before = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
