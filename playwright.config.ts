import { defineConfig } from '@playwright/test';

export default defineConfig({ testDir: 'e2e', testMatch: '*.test.ts', fullyParallel: true, workers: 3, timeout: 60_000, reporter: 'list' });
