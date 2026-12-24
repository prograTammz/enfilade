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
  { id: 'basin', make: { kind: 'basin', width: 0.7, depth: 0.46, tall: 0.55, ...CLOTH, cabinet: 'oak', metal: 'oak' }, at: [1.5, 3.77], turn: 180, height: 0.3 },
  { id: 'tap', make: { kind: 'tap', tall: 0.17, reach: 0.13, ...CLOTH }, at: [1.5, 3.905], turn: 180, on: 'basin' },
  { id: 'toilet', make: { kind: 'toilet', width: 0.37, depth: 0.64, tall: 0.8, ...CLOTH, metal: 'oak' }, at: [2.4, 3.68], turn: 180 },
  { id: 'shower-screen', make: { kind: 'shower-screen', width: 0.9, tall: 2, ...CLOTH, metal: 'oak' }, at: [3, 3.55], turn: -90 },
  { id: 'shower', make: { kind: 'shower', tall: 1.1, reach: 0.4, ...CLOTH }, at: [3.6, 3.7375], turn: 180, height: 1 },
  { id: 'glass-table', make: { kind: 'glass-table', width: 1.1, depth: 0.6, tall: 0.4, ...CLOTH, frame: 'oak' }, at: [1.6, 2.6], turn: 12 },
  { id: 'lamp', make: { kind: 'floor-lamp', tall: 1.6, wide: 0.42, ...CLOTH, shade: 'oak' }, at: [4.5, 3.5], turn: 77 },
  { id: 'mirror', make: { kind: 'mirror', width: 0.9, tall: 1.9, ...CLOTH, frame: 'oak' }, at: [4.2, 0.02], turn: 0, height: 0.2 },
].map((item) => ({ room: 'main', ...item }));

const summarise = (made: ReadonlyMap<string, unknown>): readonly (readonly [string, number, number])[] =>
  [...made].map(([id, parts]) => {
    const text = JSON.stringify(parts);
    let sum = 0;
    for (let index = 0; index < text.length; index += 1) sum = (Math.imul(sum, 31) + text.charCodeAt(index)) | 0;
    return [id, text.length, sum];
  });

for (const [name, launch] of Object.entries(BROWSERS)) {
  test(`${name} makes cloth, books, fittings and furniture exactly as Node does`, async () => {
    const [served, browser] = await Promise.all([serveHome(HOME), launch()]);
    try {
      const page = await browser.newPage();
      await page.goto(served.address);
      const text = JSON.stringify({ ...JSON.parse(await readFile(`${HOME}/home.json`, 'utf8')), items: MADE });
      const { home, problems } = checkHome(text);
      expect(problems).toEqual([]);
      const { made } = await loadFurniture(home!, async (path) => new Blob([await readFile(`${HOME}/${path}`)]), () => {});
      expect([...made.keys()].toSorted()).toEqual(['basin', 'books', 'curtain', 'glass-table', 'lamp', 'main/fitted', 'main/fittings', 'mirror', 'pile', 'rug', 'shower', 'shower-screen', 'side/fitted', 'side/fittings', 'tap', 'throw', 'toilet']);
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
