import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { writeLight } from '../src/rendering/light-file.ts';
import { findLightKey } from '../src/rendering/light-key.ts';
import { checkHome } from '../src/scene-contract/check-home.ts';
import { listLightParts } from '../src/rendering/light-parts.ts';

const ROOT = resolve(import.meta.dirname, '..');
const PLAIN = join(ROOT, 'homes/fixtures/plain');
const folder = mkdtempSync(join(tmpdir(), 'enfilade-'));
afterAll(() => rmSync(folder, { recursive: true }));

function enfilade(...options: readonly string[]) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(ROOT, 'bin/enfilade.ts'), ...options], { encoding: 'utf8' });
  return { status, stdout, stderr };
}

test('says a good home has no problems', () => {
  const { status, stdout } = enfilade('check', PLAIN);
  expect(status).toBe(0);
  expect(stdout).toMatch(/no problems.*2 rooms, 3 openings, 1 item/);
});

test('explains a problem and exits with an error', () => {
  const file = join(folder, 'home.json');
  writeFileSync(file, readFileSync(join(PLAIN, 'home.json'), 'utf8').replace('"width": 2,', '"width": 6,'));
  const text = enfilade('check', folder);
  expect(text.status).toBe(1);
  expect(text.stdout).toMatch(/1 problem\n\nwindow: .*6 m wide.*\n {2}Fix: /);
  const json = enfilade('check', file, '--json');
  expect(json.status).toBe(1);
  expect(JSON.parse(json.stdout)).toMatchObject({ ok: false, problems: [{ item: 'window' }] });
});

test('names every picture that is missing', () => {
  const sunny = join(folder, 'sunny');
  cpSync(join(ROOT, 'homes/fixtures/sunny'), sunny, { recursive: true });
  expect(enfilade('check', sunny).status).toBe(0);
  rmSync(join(sunny, 'textures/stripes/relief.webp'));
  rmSync(join(sunny, 'sky/park.webp'));
  const { problems } = JSON.parse(enfilade('check', sunny, '--json').stdout);
  expect(problems).toMatchObject([
    { item: 'stripes', problem: expect.stringMatching(/textures\/stripes\/relief\.webp is missing/) },
    { item: 'sky', problem: expect.stringMatching(/sky\/park\.webp is missing/) },
  ]);
});

test('names furniture that does not fit, and a model that is missing', () => {
  const furnished = join(folder, 'furnished');
  cpSync(PLAIN, furnished, { recursive: true });
  const text = readFileSync(join(furnished, 'home.json'), 'utf8');
  const problemsWith = (items: readonly object[]): unknown => {
    writeFileSync(join(furnished, 'home.json'), JSON.stringify({ ...JSON.parse(text), items }));
    return JSON.parse(enfilade('check', furnished, '--json').stdout).problems;
  };
  const table = { id: 'table', model: 'test-table', room: 'main', at: [3.6, 2.8], turn: 0 };
  expect(problemsWith([table, { ...table, id: 'second', at: [2.6, 2.8] }])).toMatchObject([{ item: 'second', problem: 'It overlaps "table".' }]);
  expect(problemsWith([{ ...table, at: [4.6, 2], turn: 90 }])).toMatchObject([{ item: 'table', problem: expect.stringContaining('It blocks the way') }]);
  expect(problemsWith([table, { ...table, id: 'other', model: 'test-tabel' }])).toMatchObject([{ item: 'other', problem: 'The model models/test-tabel.glb is missing.', fix: expect.stringMatching(/Did you mean "test-table"\?.*enfilade import/) }]);
  writeFileSync(join(furnished, 'models/test-table.glb'), 'not a model');
  expect(problemsWith([table])).toMatchObject([{ item: 'table', problem: 'The model models/test-table.glb cannot be read.' }]);
});

test('says whether the light is baked, and whether the home has changed since', async () => {
  const lit = join(folder, 'lit');
  cpSync(PLAIN, lit, { recursive: true });
  const lightOf = (): string => JSON.parse(enfilade('check', lit, '--json').stdout).light;
  expect(lightOf()).toBe('missing');
  expect(enfilade('check', lit).stdout).toMatch(/not baked yet.*enfilade bake/);
  const { home } = checkHome(readFileSync(join(lit, 'home.json'), 'utf8'));
  const [day] = listLightParts(home!);
  const light = join(lit, day!.file);
  mkdirSync(dirname(light));
  writeFileSync(light, await writeLight({ key: findLightKey(home!, day!, null, new Map([['test-table', readFileSync(join(lit, 'models/test-table.glb'))]])), size: 1, layers: [] }));
  expect(lightOf()).toBe('ready');
  writeFileSync(join(lit, 'home.json'), readFileSync(join(lit, 'home.json'), 'utf8').replace('"width": 2,', '"width": 1.9,'));
  expect(lightOf()).toBe('old');
  expect(enfilade('check', lit)).toMatchObject({ status: 0, stdout: expect.stringMatching(/light is old.*enfilade bake/) });
  writeFileSync(light, 'something else');
  expect(lightOf()).toBe('old');
});

test('refuses a model or texture without its source or licence, and imports nothing', () => {
  const home = join(folder, 'bare');
  cpSync(PLAIN, home, { recursive: true });
  const model = join(folder, 'any.glb');
  writeFileSync(model, '');
  expect(enfilade('import', model, home)).toMatchObject({ status: 2, stderr: expect.stringMatching(/known origin.*--source.*--licence/) });
  expect(enfilade('import', model, home, '--source', 'https://example.com/a')).toMatchObject({ status: 2, stderr: expect.stringMatching(/Add --licence/) });
  expect(enfilade('import', model, home, '--licence', 'CC0-1.0', '--source', ' ')).toMatchObject({ status: 2, stderr: expect.stringMatching(/Add --source/) });
  expect(existsSync(join(home, 'models/any.glb'))).toBe(false);
  const pictures = join(folder, 'oak');
  mkdirSync(pictures);
  expect(enfilade('import', pictures, home, '--covers', '2')).toMatchObject({ status: 2, stderr: expect.stringMatching(/known origin/) });
  expect(enfilade('import', pictures, home, '--source', 'here', '--licence', 'mine')).toMatchObject({ status: 2, stderr: expect.stringMatching(/--covers 2.4/) });
  expect(existsSync(join(home, 'textures'))).toBe(false);
});

test('explains how to use it', () => {
  expect(enfilade()).toMatchObject({ status: 2, stderr: expect.stringMatching(/enfilade check/) });
  expect(enfilade('chekc')).toMatchObject({ status: 2, stderr: expect.stringMatching(/"chekc"/) });
  expect(enfilade('shot', PLAIN, '--from', '1,1', '--look', '2,2', '--time', 'midnight')).toMatchObject({ status: 2, stderr: expect.stringMatching(/no time called "midnight".*Use one of: day/) });
  expect(enfilade('shot', PLAIN, '--from', 'here')).toMatchObject({ status: 2, stderr: expect.stringMatching(/--from 1\.2,3\.4/) });
  expect(enfilade('bake', PLAIN, '--rays', 'many')).toMatchObject({ status: 2, stderr: expect.stringMatching(/--rays 1024/) });
  expect(enfilade('check')).toMatchObject({ status: 2, stderr: expect.stringMatching(/which home/) });
  expect(enfilade('check', join(folder, 'nowhere'))).toMatchObject({ status: 2, stderr: expect.stringMatching(/nowhere/) });
});
