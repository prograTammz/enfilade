import { chromium, expect, test, webkit } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { serveHome } from '../src/agent-tools/serve.ts';
import { loadFurniture } from '../src/runtime/load-furniture.ts';
import { checkHome } from '../src/scene-contract/check-home.ts';

const BROWSERS = { chromium: () => chromium.launch({ channel: 'chromium' }), webkit: () => webkit.launch() };
const HOME = 'homes/fixtures/plain';
const CLOTH = { material: 'oak' };
const PRINTED = { ...CLOTH, paper: 'oak' };
const MADE = [
  { id: 'table', model: 'test-table', at: [2.5, 2], turn: 30 },
  { id: 'rug', make: { kind: 'rug', width: 2.4, depth: 1.6, thickness: 0.02, ...CLOTH }, at: [2.5, 2], turn: 12 },
  { id: 'throw', make: { kind: 'throw', width: 0.9, depth: 1.2, ...CLOTH }, at: [2.7, 2.1], turn: 47, on: 'table' },
  { id: 'curtain', make: { kind: 'curtain', width: 0.8, height: 2.4, ...CLOTH, rail: 'oak' }, at: [2, 0.06], turn: 0, height: 0 },
  { id: 'books', make: { kind: 'books', width: 1, depth: 0.2, ...PRINTED }, at: [2.5, 2], turn: 30, on: 'table' },
  { id: 'pile', make: { kind: 'book-pile', count: 5, ...PRINTED }, at: [1, 3], turn: 77 },
].map((item) => ({ room: 'main', ...item }));

const summarise = (made: ReadonlyMap<string, unknown>): readonly (readonly [string, number, number])[] =>
  [...made].map(([id, parts]) => {
    const text = JSON.stringify(parts);
    let sum = 0;
    for (let index = 0; index < text.length; index += 1) sum = (Math.imul(sum, 31) + text.charCodeAt(index)) | 0;
    return [id, text.length, sum];
  });

for (const [name, launch] of Object.entries(BROWSERS)) {
  test(`${name} makes a rug, throw, curtain and books exactly as Node does`, async () => {
    const [served, browser] = await Promise.all([serveHome(HOME), launch()]);
    try {
      const page = await browser.newPage();
      await page.goto(served.address);
      const text = JSON.stringify({ ...JSON.parse(await readFile(`${HOME}/home.json`, 'utf8')), items: MADE });
      const { home, problems } = checkHome(text);
      expect(problems).toEqual([]);
      const { made } = await loadFurniture(home!, async (path) => new Blob([await readFile(`${HOME}/${path}`)]), () => {});
      expect([...made.keys()].toSorted()).toEqual(['books', 'curtain', 'pile', 'rug', 'throw']);
      const there = await page.evaluate(
        async ([scene, summary]) => {
          const load = (path: string): Promise<Record<string, (...inputs: unknown[]) => unknown>> => import(path);
          const [furniture, files, check] = await Promise.all(['runtime/load-furniture', 'page/load', 'scene-contract/check-home'].map((file) => load(`/src/${file}.ts`)));
          const result = (await furniture!['loadFurniture']!((check!['checkHome']!(scene) as { home: unknown }).home, files!['loadFile'], () => {})) as { made: ReadonlyMap<string, unknown> };
          return (new Function(`return ${summary}`)() as (made: ReadonlyMap<string, unknown>) => unknown)(result.made);
        },
        [text, summarise.toString()] as const,
      );
      expect(there).toEqual(summarise(made));
    } finally {
      await Promise.all([browser.close(), served.close()]);
    }
  });
}
