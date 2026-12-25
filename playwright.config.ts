import { defineConfig } from '@playwright/test';

const BAKES = ['bake.test.ts', 'cloth.test.ts', 'furniture-light.test.ts', 'item-light.test.ts', 'probes.test.ts', 'relief.test.ts', 'times.test.ts'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  projects: [
    { name: 'bakes', testMatch: BAKES, workers: 1 },
    { name: 'pages', testMatch: '*.test.ts', testIgnore: BAKES },
  ],
});
