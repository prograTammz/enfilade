export interface Way {
  readonly id: 'page' | 'thread' | 'thread-timer' | 'thread-timer-scroll';
  readonly thread: boolean;
  readonly clock: 'screen' | 'timer';
  readonly keepsScrolling: boolean;
}

export const WAYS: readonly Way[] = [
  { id: 'page', thread: false, clock: 'screen', keepsScrolling: false },
  { id: 'thread', thread: true, clock: 'screen', keepsScrolling: false },
  { id: 'thread-timer', thread: true, clock: 'timer', keepsScrolling: false },
  { id: 'thread-timer-scroll', thread: true, clock: 'timer', keepsScrolling: true },
];

export interface Recording {
  readonly picture: string;
  readonly averageFps: number;
  readonly longestMs: number;
  readonly medianMs: number;
  readonly over25Ms: number;
  readonly drawsSkippedBecauseGpuWasBusy: number;
  readonly medianGpuDelayMs: number;
  readonly frameTimesMs: readonly number[];
}

export interface Job {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly seconds: number;
  readonly clock: Way['clock'];
}

export type ToThread = { readonly kind: 'start'; readonly canvas: OffscreenCanvas; readonly job: Job } | { readonly kind: 'turn'; readonly yaw: number };
export type FromThread =
  | { readonly kind: 'second'; readonly left: number }
  | { readonly kind: 'done'; readonly recording: Recording }
  | { readonly kind: 'failed'; readonly reason: string };
