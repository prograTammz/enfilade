import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { port: 5190, strictPort: true },
  test: { include: ['src/**/*.test.ts', 'bin/**/*.test.ts'] },
});
