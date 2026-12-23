#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { check, describeCheck } from '../src/agent-tools/check.ts';

const USAGE = `Usage:
  enfilade check <home>    Is the scene file valid, and does everything fit?

<home> is a folder with a home.json, or the file itself.
Add --json for output that a program can read.`;

class Misused extends Error {}

async function runCheck([path]: readonly string[], json: boolean): Promise<number> {
  if (!path) throw new Misused('Say which home to check.');
  const result = await check(path).catch((error: NodeJS.ErrnoException) => {
    throw error.code === 'ENOENT' ? new Misused(`There is no home at ${error.path}.`) : error;
  });
  const { ok, file, problems } = result;
  console.log(json ? JSON.stringify({ ok, file, problems }, null, 2) : describeCheck(result));
  return ok ? 0 : 1;
}

const COMMANDS: Readonly<Record<string, typeof runCheck>> = { check: runCheck };

async function run(): Promise<number> {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean', default: false }, help: { type: 'boolean', default: false } } });
  const [name, ...rest] = positionals;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (!name) throw new Misused('Say what to do.');
  if (!Object.hasOwn(COMMANDS, name)) throw new Misused(`There is no command called "${name}".`);
  return COMMANDS[name]!(rest, values.json);
}

try {
  process.exitCode = await run();
} catch (error) {
  const { code } = error as NodeJS.ErrnoException;
  if (!(error instanceof Misused) && !code?.startsWith('ERR_PARSE_ARGS')) throw error;
  console.error(`${(error as Error).message}\n\n${USAGE}`);
  process.exitCode = 2;
}
