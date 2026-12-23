import { access, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Home, Problem } from '../scene-contract/home.ts';
import { TEXTURE_FILES } from '../rendering/texture-files.ts';
import { checkHome } from '../scene-contract/check-home.ts';

export interface CheckResult {
  readonly ok: boolean;
  readonly file: string;
  readonly home: Home | null;
  readonly problems: readonly Problem[];
}

async function findMissingFiles({ materials, sky }: Home, folder: string): Promise<readonly Problem[]> {
  const wanted = [
    ...materials.flatMap(({ id, texture }) => (texture ? Object.values(TEXTURE_FILES).map((name) => ({ item: id, file: `${texture.folder}/${name}` })) : [])),
    ...(sky ? [{ item: 'sky', file: sky.picture }] : []),
  ];
  const found = await Promise.all(
    wanted.map(async ({ item, file }): Promise<Problem | null> => {
      const isThere = await access(join(folder, file)).then(() => true, () => false);
      return isThere ? null : { item, problem: `The picture ${file} is missing.`, fix: `Put it in ${folder}, or change the name in the scene file.` };
    }),
  );
  return found.filter((problem) => problem !== null);
}

export async function check(path: string): Promise<CheckResult> {
  const file = (await stat(path)).isDirectory() ? join(path, 'home.json') : path;
  const { home, problems: written } = checkHome(await readFile(file, 'utf8'));
  const problems = [...written, ...(home ? await findMissingFiles(home, dirname(file)) : [])];
  return { ok: problems.length === 0, file, home, problems };
}

const count = (amount: number, word: string): string => `${amount} ${word}${amount === 1 ? '' : 's'}`;

export function describeCheck({ file, home, problems }: CheckResult): string {
  if (problems.length > 0) {
    return [`${file}: ${count(problems.length, 'problem')}`, ...problems.map(({ item, problem, fix }) => `${item}: ${problem}\n  Fix: ${fix}`)].join('\n\n');
  }
  return `${file}: no problems. ${count(home!.rooms.length, 'room')}, ${count(home!.openings.length, 'opening')}, ${count(home!.items.length, 'item')}.`;
}
