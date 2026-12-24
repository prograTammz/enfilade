import { access, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Home, Problem } from '../scene-contract/home.ts';
import { LIGHT_FILE, readLightKey } from '../rendering/light-file.ts';
import { findLightKey } from '../rendering/light-key.ts';
import { TEXTURE_FILES } from '../rendering/texture-files.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { chooseTime } from '../scene-contract/lamps.ts';
import { modelFile } from '../scene-contract/model-file.ts';
import { checkFurniture } from './check-furniture.ts';

export interface CheckResult {
  readonly ok: boolean;
  readonly file: string;
  readonly home: Home | null;
  readonly problems: readonly Problem[];
  readonly light: 'ready' | 'old' | 'missing' | null;
}

async function findMissingFiles({ materials, times }: Home, folder: string): Promise<readonly Problem[]> {
  const wanted = [
    ...materials.flatMap(({ id, texture }) => (texture ? Object.values(TEXTURE_FILES).map((name) => ({ item: id, file: `${texture.folder}/${name}` })) : [])),
    ...times.flatMap(({ sky }) => (sky ? [{ item: 'sky', file: sky.picture }] : [])),
  ];
  const found = await Promise.all(
    wanted.map(async ({ item, file }): Promise<Problem | null> => {
      const isThere = await access(join(folder, file)).then(() => true, () => false);
      return isThere ? null : { item, problem: `The picture ${file} is missing.`, fix: `Put it in ${folder}, or change the name in the scene file.` };
    }),
  );
  return found.filter((problem) => problem !== null);
}

async function findLightState(home: Home, folder: string): Promise<CheckResult['light']> {
  const read = (name: string): Promise<Uint8Array | null> => readFile(join(folder, name)).catch(() => null);
  const names = [...new Set(home.items.flatMap(({ model }) => model ?? []))];
  const time = chooseTime(home);
  const [light, sky, models] = await Promise.all([read(LIGHT_FILE), time.sky && read(time.sky.picture), Promise.all(names.map(async (name) => [name, await readFile(join(folder, modelFile(name)))] as const))]);
  if (!light) return 'missing';
  try {
    return readLightKey(light) === findLightKey(home, time, sky, new Map(models)) ? 'ready' : 'old';
  } catch {
    return 'old';
  }
}

export async function check(path: string): Promise<CheckResult> {
  const file = (await stat(path)).isDirectory() ? join(path, 'home.json') : path;
  const { home, problems: written } = checkHome(await readFile(file, 'utf8'));
  const found = home && (await Promise.all([findMissingFiles(home, dirname(file)), written.length === 0 ? checkFurniture(home, dirname(file)) : []]));
  const problems = [...written, ...(found ?? []).flat()];
  const light = home && problems.length === 0 ? await findLightState(home, dirname(file)) : null;
  return { ok: problems.length === 0, file, home, problems, light };
}

const count = (amount: number, word: string): string => `${amount} ${word}${amount === 1 ? '' : 's'}`;

const LIGHT_STATES = {
  ready: 'Its light is baked.',
  old: 'Its light is old, because the home or the way light is baked has changed since, so it is not shown.',
  missing: 'Its light is not baked yet, so it looks flat.',
};

function describeLight(light: CheckResult['light'], folder: string): string {
  if (!light) return '';
  return `\n${LIGHT_STATES[light]}${light === 'ready' ? '' : ` Run: enfilade bake ${folder}`}`;
}

export function describeCheck({ file, home, problems, light }: CheckResult): string {
  if (problems.length > 0) {
    return [`${file}: ${count(problems.length, 'problem')}`, ...problems.map(({ item, problem, fix }) => `${item}: ${problem}\n  Fix: ${fix}`)].join('\n\n');
  }
  return `${file}: no problems. ${count(home!.rooms.length, 'room')}, ${count(home!.openings.length, 'opening')}, ${count(home!.items.length, 'item')}.${describeLight(light, dirname(file))}`;
}
