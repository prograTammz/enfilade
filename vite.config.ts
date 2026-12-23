import { defineConfig } from 'vitest/config';
import { homeFiles } from './src/agent-tools/serve.ts';

export default defineConfig({
  plugins: [homeFiles(process.env['ENFILADE_HOME'] ?? 'homes/fixtures/plain')],
  server: { port: 5190, strictPort: true },
  test: { include: ['src/**/*.test.ts', 'bin/**/*.test.ts'] },
});
