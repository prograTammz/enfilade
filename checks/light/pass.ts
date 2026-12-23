import { FRAME_LIMIT_MS } from '../measure/frames.ts';

const LONGEST_SETTLE_MS = 2000;

export interface MoveTiming {
  readonly settledMs: number | null;
  readonly longestFrameMs: number;
}

export function movePassed({ settledMs, longestFrameMs }: MoveTiming): boolean {
  return settledMs !== null && settledMs <= LONGEST_SETTLE_MS && longestFrameMs <= FRAME_LIMIT_MS;
}
