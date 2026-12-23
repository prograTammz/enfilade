import type { Home, Problem } from './home.ts';
import { findJsonMistake } from './json-position.ts';
import { findProblems } from './problems.ts';
import { readHome } from './read-home.ts';

export interface CheckedHome {
  readonly home: Home | null;
  readonly problems: readonly Problem[];
}

export function checkHome(text: string): CheckedHome {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    const { line, column } = findJsonMistake(text);
    return { home: null, problems: [{ item: 'home', problem: `The file is not valid JSON at line ${line}, column ${column}.`, fix: 'Look there for a missing or extra comma, quote or bracket. JSON has no comments.' }] };
  }
  const { home, problems, brokenIds } = readHome(value);
  return { home: problems.length === 0 ? home : null, problems: [...problems, ...findProblems(home, brokenIds)] };
}
