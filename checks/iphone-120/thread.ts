import { record } from './record.ts';
import type { FromThread, ToThread } from './ways.ts';

const page = self as unknown as { postMessage(message: FromThread): void };
const view = { yaw: 0 };

addEventListener('message', ({ data }: MessageEvent<ToThread>) => {
  if (data.kind === 'turn') {
    view.yaw = data.yaw;
    return;
  }
  record(data.canvas, data.job, view, (left) => page.postMessage({ kind: 'second', left })).then(
    (recording) => page.postMessage({ kind: 'done', recording }),
    (error: unknown) => page.postMessage({ kind: 'failed', reason: error instanceof Error ? error.message : String(error) }),
  );
});
