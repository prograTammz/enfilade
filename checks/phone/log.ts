// Sends what happens on the phone to the laptop, because a phone has no console to look at.
const MOST_LINES = 80;
const lines: string[] = [];
const seen = new Set<string>();
const logName = `phone-log-${new URLSearchParams(location.search).get('log') ?? 'iphone'}`;

/** Sends one line. The same line is only sent once, because GPU errors repeat every frame. */
export function note(text: string): void {
  if (seen.has(text) || lines.length >= MOST_LINES) return;
  seen.add(text);
  lines.push(`${Math.round(performance.now())} ms: ${text.slice(0, 1500)}`);
  fetch(`/report/${logName}`, { method: 'POST', body: JSON.stringify({ browser: navigator.userAgent, lines }) }).catch(() => {});
}

/** Calls back with the first error. Has to run before anything else on the page. */
export function watchForErrors(onFirst: (text: string) => void): void {
  let first = true;
  const failed = (text: string): void => {
    note(`ERROR ${text}`);
    if (first) onFirst(text);
    first = false;
  };
  addEventListener('error', (event) => failed(event.message));
  addEventListener('unhandledrejection', (event) => failed(String((event.reason as Error | undefined)?.stack ?? event.reason)));
  for (const level of ['error', 'warn'] as const) {
    const original = console[level].bind(console);
    console[level] = (...parts: unknown[]) => {
      original(...parts);
      const text = parts.map(String).join(' ');
      if (text.includes('[vite]') || text.includes('Vite server')) return;
      if (level === 'error') failed(text);
      else note(`warning ${text}`);
    };
  }
}

export async function noteGpu(): Promise<void> {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return note('no WebGPU');
  const { maxTextureDimension2D, maxBufferSize, maxStorageBufferBindingSize, maxStorageBuffersPerShaderStage, maxSampledTexturesPerShaderStage } = adapter.limits;
  note(`gpu ${adapter.info.vendor} ${adapter.info.architecture}, features ${[...adapter.features].sort().join(' ')}`);
  note(`limits ${JSON.stringify({ maxTextureDimension2D, maxBufferSize, maxStorageBufferBindingSize, maxStorageBuffersPerShaderStage, maxSampledTexturesPerShaderStage })}`);
}
