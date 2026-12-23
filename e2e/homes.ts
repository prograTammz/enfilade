import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import type { Place } from './places.ts';

export async function copyHome<T>(name: string, change: (home: Record<string, unknown>) => void, use: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'enfilade-'));
  try {
    await cp(`homes/fixtures/${name}`, folder, { recursive: true });
    const file = join(folder, 'home.json');
    const home = JSON.parse(await readFile(file, 'utf8'));
    change(home);
    await writeFile(file, JSON.stringify(home));
    return await use(folder);
  } finally {
    await rm(folder, { recursive: true });
  }
}

export const withHome = (name: string, change: (home: Record<string, unknown>) => void, use: (address: string) => Promise<void>): Promise<void> =>
  copyHome(name, change, async (folder) => {
    const served = await serveHome(folder);
    await use(served.address).finally(() => served.close());
  });

export async function lookAt(page: Page, address: string, from: Place, at: Place): Promise<Buffer> {
  const write = ([x, y, z]: Place): string => [x, z, y].join();
  await page.goto(`${address}/?${new URLSearchParams({ from: write(from), look: write(at) })}`);
  const state = await page.waitForFunction(() => document.documentElement.dataset['state'], null, { timeout: 30_000 });
  expect(await state.jsonValue()).toBe('ready');
  return page.screenshot();
}
