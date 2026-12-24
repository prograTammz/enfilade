import { existsSync, globSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const CODE = /\.[cm]?[jt]sx?$/;
const TEST = /\.test\.ts$/;

function findComments(path: string, text: string): readonly string[] {
  if (CODE.test(path)) return parseSync(path, text).comments.map((comment) => comment.value.trim());
  if (/\.(html|svg)$/.test(path)) return [...text.matchAll(/<!--([\s\S]*?)-->/g)].map((match) => match[1]!.trim());
  if (path.endsWith('.css')) return [...text.matchAll(/\/\*([\s\S]*?)\*\//g)].map((match) => match[1]!.trim());
  return [];
}

function findHomesUsed(path: string, text: string): readonly string[] {
  const mentioned = [...text.matchAll(/(['"`])((?:\.{1,2}\/)*[^'"`\n]*?homes\/[^'"`\n]*)\1/g)].map((match) => match[2]!);
  const allowed = (home: string): boolean => TEST.test(path) && /(^|\/)homes\/fixtures(\/|$)/.test(home);
  return mentioned.filter((home) => !allowed(home));
}

function findPageUses(text: string): readonly string[] {
  return [...text.matchAll(/(?<![\w.'"])(?:document|window|localStorage|sessionStorage)\.\w+/g)].map((match) => match[0]);
}

const ONLY_IN_NODE = ['src/asset-pipeline/triangles.ts', 'src/asset-pipeline/import-texture.ts'];

function findRoughMaths(text: string): readonly string[] {
  return [...text.matchAll(/Math\.(?:a?cos|a?sin|a?tan|atan2|cosh|sinh|tanh|exp|expm1|log|log2|log10|log1p|pow|hypot|cbrt)\b/g)].map((match) => match[0]);
}

function filesIn(...folders: readonly string[]): readonly string[] {
  return folders
    .filter((folder) => existsSync(resolve(ROOT, folder)))
    .flatMap((folder) => globSync(`${folder}/**/*.{ts,tsx,js,mjs,cjs,html,css,svg}`, { cwd: ROOT }));
}

const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');

describe('no comments in code', () => {
  test.each([
    ['a line', 'a.ts', 'const a = 1; // one', ['one']],
    ['a block', 'a.ts', '/* two */ const a = 1;', ['two']],
    ['a description above a function', 'a.ts', '/** three */ export function a() {}', ['* three']],
    ['a page', 'a.html', '<p>hi</p><!-- four -->', ['four']],
    ['a style', 'a.css', 'p { color: red; /* five */ }', ['five']],
  ])('finds a comment in %s', (_kind, path, text, expected) => {
    expect(findComments(path, text)).toEqual(expected);
  });

  test('does not mistake a web address or a pattern for a comment', () => {
    expect(findComments('a.ts', "const site = 'https://example.com'; const slashes = /\\/\\/.*/;")).toEqual([]);
  });

  test('there are none in this project', () => {
    const found = filesIn('src', 'bin', 'e2e', 'homes').flatMap((path) => findComments(path, read(path)).map((comment) => `${path}: ${comment}`));
    expect(found).toEqual([]);
  });
});

describe('the engine knows no home', () => {
  test('finds a home that the engine uses', () => {
    expect(findHomesUsed('src/a.ts', "import home from '../homes/apartment/home.json';")).toEqual(['../homes/apartment/home.json']);
    expect(findHomesUsed('src/a.ts', "read('homes/fixtures/plain.json');")).toEqual(['homes/fixtures/plain.json']);
  });

  test('lets engine tests use the fixture homes only', () => {
    expect(findHomesUsed('src/a.test.ts', "read('../../homes/fixtures/plain.json');")).toEqual([]);
    expect(findHomesUsed('src/a.test.ts', "read('../../homes/apartment/home.json');")).toEqual(['../../homes/apartment/home.json']);
  });

  test('the engine uses none', () => {
    const files = filesIn('src').filter((path) => path !== relative(ROOT, import.meta.filename));
    const found = files.flatMap((path) => findHomesUsed(path, read(path)).map((home) => `${path}: ${home}`));
    expect(found).toEqual([]);
  });
});

describe('only src/page touches the web page', () => {
  test('finds code that uses the page', () => {
    expect(findPageUses("const wide = window.innerWidth; document.querySelector('p');")).toEqual(['window.innerWidth', 'document.querySelector']);
    expect(findPageUses("const kind = 'window'; const { window } = kinds; opening.window.sill;")).toEqual([]);
  });

  test('nothing else does', () => {
    const files = filesIn('src').filter((path) => !/^src\/(page|agent-tools)\//.test(path) && path !== relative(ROOT, import.meta.filename));
    expect(files.flatMap((path) => findPageUses(read(path)).map((use) => `${path}: ${use}`))).toEqual([]);
  });
});

describe('every browser makes the same shapes', () => {
  test('finds maths that browsers round differently', () => {
    expect(findRoughMaths('Math.hypot(a, b) + Math.sin(c) + Math.sqrt(d) + Math.round(e)')).toEqual(['Math.hypot', 'Math.sin']);
  });

  test('what makes shapes uses none', () => {
    const files = filesIn('src/asset-pipeline', 'src/home-builder', 'src/scene-contract').filter((path) => !TEST.test(path) && !ONLY_IN_NODE.includes(path));
    expect(files.length).toBeGreaterThan(20);
    expect(files.flatMap((path) => findRoughMaths(read(path)).map((use) => `${path}: ${use}`))).toEqual([]);
  });
});
