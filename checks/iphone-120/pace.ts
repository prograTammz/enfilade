export interface Beat {
  readonly draw: boolean;
  readonly waitMs: number;
}

const EARLY_MS = 0.5;

export function createPacer(everyMs: number): (nowMs: number) => Beat {
  let dueMs: number | null = null;
  return (nowMs) => {
    dueMs ??= nowMs;
    if (nowMs < dueMs - EARLY_MS) return { draw: false, waitMs: dueMs - nowMs };
    dueMs += everyMs;
    if (dueMs <= nowMs) dueMs = nowMs + everyMs;
    return { draw: true, waitMs: dueMs - nowMs };
  };
}
