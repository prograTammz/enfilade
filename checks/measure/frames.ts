/** 30 frames per second. A single longer frame is visible as a stutter. */
export const FRAME_LIMIT_MS = 1000 / 30;

export interface FrameSummary {
  readonly frames: number;
  readonly longestMs: number;
  readonly medianMs: number;
  readonly overLimit: number;
}

export function summariseFrames(frameTimesMs: readonly number[]): FrameSummary {
  if (frameTimesMs.length === 0) throw new Error('No frames were recorded');
  const sorted = frameTimesMs.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  return {
    frames: sorted.length,
    longestMs: sorted.at(-1)!,
    medianMs: (sorted[Math.ceil(middle) - 1]! + sorted[Math.floor(middle)]!) / 2,
    overLimit: sorted.filter((ms) => ms > FRAME_LIMIT_MS).length,
  };
}
