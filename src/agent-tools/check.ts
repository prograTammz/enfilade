import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Home, Problem } from '../scene-contract/home.ts';
import { checkHome } from '../scene-contract/check-home.ts';

export interface CheckResult {
  readonly ok: boolean;
  readonly file: string;
  readonly home: Home | null;
  readonly problems: readonly Problem[];
}

export async function check(path: string): Promise<CheckResult> {
  const file = (await stat(path)).isDirectory() ? join(path, 'home.json') : path;
  const { home, problems } = checkHome(await readFile(file, 'utf8'));
  return { ok: problems.length === 0, file, home, problems };
}

const count = (amount: number, word: string): string => `${amount} ${word}${amount === 1 ? '' : 's'}`;

export function describeCheck({ file, home, problems }: CheckResult): string {
  if (problems.length > 0) {
    return [`${file}: ${count(problems.length, 'problem')}`, ...problems.map(({ item, problem, fix }) => `${item}: ${problem}\n  Fix: ${fix}`)].join('\n\n');
  }
  return `${file}: no problems. ${count(home!.rooms.length, 'room')}, ${count(home!.openings.length, 'opening')}, ${count(home!.items.length, 'item')}.`;
}
