export interface Beat {
  readonly draw: boolean;
  readonly waitMs: number;
  readonly atMs: number;
}

export interface Pacer {
  beat(nowMs: number): Beat;
  followScreen(screenMs: number): void;
}

const EARLY_MS = 0.5;
const PULL = 0.1;

export function createPacer(everyMs: number): Pacer {
  let dueMs: number | null = null;
  return {
    beat(nowMs) {
      dueMs ??= nowMs;
      const atMs = dueMs;
      if (nowMs < dueMs - EARLY_MS) return { draw: false, waitMs: dueMs - nowMs, atMs };
      dueMs += everyMs;
      if (dueMs <= nowMs) dueMs = nowMs + everyMs;
      return { draw: true, waitMs: dueMs - nowMs, atMs };
    },
    followScreen(screenMs) {
      if (dueMs === null) return;
      const beats = (dueMs - screenMs) / everyMs;
      dueMs -= (beats - Math.round(beats)) * everyMs * PULL;
    },
  };
}
