import { FRAME_LIMIT_MS, summariseFrames, type FrameSummary } from '../measure/frames.ts';

export const RUN_SECONDS = 180;
/** Safari on iPhone may only report whole milliseconds, so a frame of exactly 1/30 s can read as 34. */
const CLOCK_ROUNDING_MS = 1;

export interface Recording {
  readonly frameTimesMs: readonly number[];
  readonly reloads: number;
}

export interface Judgement extends FrameSummary {
  readonly passed: boolean;
  readonly seconds: number;
  readonly tooLong: number;
  readonly firstHalfMinuteFps: number;
  readonly lastHalfMinuteFps: number;
}

/** Average frame rate over the first 30 seconds of these frames. */
function halfMinuteFps(frameTimesMs: readonly number[]): number {
  let total = 0;
  let frames = 0;
  for (const ms of frameTimesMs) {
    if (total >= 30_000) break;
    total += ms;
    frames += 1;
  }
  return (frames * 1000) / total;
}

export function judge({ frameTimesMs, reloads }: Recording): Judgement {
  const seconds = frameTimesMs.reduce((sum, ms) => sum + ms, 0) / 1000;
  const tooLong = frameTimesMs.filter((ms) => ms > FRAME_LIMIT_MS + CLOCK_ROUNDING_MS).length;
  return {
    passed: reloads === 0 && tooLong === 0 && seconds >= RUN_SECONDS - 1,
    seconds,
    tooLong,
    firstHalfMinuteFps: halfMinuteFps(frameTimesMs),
    lastHalfMinuteFps: halfMinuteFps(frameTimesMs.toReversed()),
    ...summariseFrames(frameTimesMs),
  };
}
