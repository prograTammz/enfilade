import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';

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

test('explains how to use it', () => {
  expect(enfilade()).toMatchObject({ status: 2, stderr: expect.stringMatching(/enfilade check/) });
  expect(enfilade('chekc')).toMatchObject({ status: 2, stderr: expect.stringMatching(/"chekc"/) });
  expect(enfilade('shot', PLAIN, '--from', 'here')).toMatchObject({ status: 2, stderr: expect.stringMatching(/--from 1\.2,3\.4/) });
  expect(enfilade('check')).toMatchObject({ status: 2, stderr: expect.stringMatching(/which home/) });
  expect(enfilade('check', join(folder, 'nowhere'))).toMatchObject({ status: 2, stderr: expect.stringMatching(/nowhere/) });
});
