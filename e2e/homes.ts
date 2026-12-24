import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { bake } from '../src/agent-tools/bake.ts';
import { serveHome } from '../src/agent-tools/serve.ts';
import { listLightParts } from '../src/rendering/light-parts.ts';
import { checkHome } from '../src/scene-contract/check-home.ts';
import type { Place } from './places.ts';

export async function copyHome<T>(name: string, change: Change, use: (folder: string) => Promise<T>): Promise<T> {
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

export async function bakeInto(folder: string, rays: number): Promise<readonly string[]> {
  const { home } = checkHome(await readFile(join(folder, 'home.json'), 'utf8'));
  const files = listLightParts(home!).map(({ file }) => file);
  return (await bake(folder, folder, files, rays)).map(({ out }) => out);
}

type Change = (home: Record<string, unknown>) => void;

export const withoutTrim = (change: Change = () => {}): Change => (home) => {
  change(home);
  for (const room of home['rooms'] as object[]) Object.assign(room, { skirting: null, fittings: null });
  for (const opening of home['openings'] as { readonly kind: string }[]) Object.assign(opening, opening.kind === 'window' ? { frame: null } : { casing: null });
};

export const withHome = (name: string, change: Change, use: (address: string) => Promise<void>): Promise<void> =>
  copyHome(name, change, async (folder) => {
    const served = await serveHome(folder);
    await use(served.address).finally(() => served.close());
  });

export function changeMaterials(model: Buffer, change: (material: Record<string, unknown>) => void): Buffer {
  const end = 20 + model.readUInt32LE(12);
  const words = JSON.parse(model.subarray(20, end).toString());
  words.materials.forEach(change);
  const text = Buffer.from(JSON.stringify(words));
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const changed = Buffer.concat([model.subarray(0, 20), padded, model.subarray(end)]);
  changed.writeUInt32LE(changed.length, 8);
  changed.writeUInt32LE(padded.length, 12);
  return changed;
}

export async function lookAt(page: Page, address: string, from: Place, at: Place, openDoors: readonly string[] = [], time?: string): Promise<Buffer> {
  const write = ([x, y, z]: Place): string => [x, z, y].join();
  await page.goto(`${address}/?${new URLSearchParams({ from: write(from), look: write(at), open: openDoors.join(), ...(time ? { time } : {}) })}`);
  const state = await page.waitForFunction(() => document.documentElement.dataset['state'], null, { timeout: 30_000 });
  expect(await state.jsonValue()).toBe('ready');
  return page.screenshot();
}
