import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'checks',
  // Clear of the ports used by other projects on this Mac (5173, 5174, 8787).
  server: { port: 5190, strictPort: true },
});
