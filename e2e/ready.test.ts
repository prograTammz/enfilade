import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { changeMaterials, copyHome } from './homes.ts';
import { photographStill } from './pictures.ts';
import { SIZE } from './places.ts';

const MODELS = 'homes/fixtures/plain/models';
const SILVER = { id: 'silver', colour: '#f0f0f0', roughness: 0.02, metal: true };
const createMirror = (id: string, at: readonly [number, number], turn: number): object => ({ id, make: { kind: 'mirror', width: 0.8, tall: 1.6, material: 'silver', frame: 'oak' }, room: 'entry', at, turn, height: 0.4 });

const TABLE = { id: 'table', model: 'test-table', room: 'room', at: [2.6, -2.6], turn: 0 };
const CASES: readonly (readonly [string, readonly object[]])[] = [
  ['mirrors beside the visitor', [createMirror('left', [0.015, 0.9], -90), createMirror('right', [1.985, 0.9], 90)]],
  ['a mirror behind the visitor', [{ ...createMirror('behind', [0.3, 1.985], 180), make: { kind: 'mirror', width: 0.4, tall: 1.6, material: 'silver', frame: 'oak' } }]],
  ['a cut-out table behind the door', [TABLE]],
];

function furnish(home: any, items: readonly object[]): void {
  home.items = items;
  home.materials.push(SILVER);
  home.openings.push({ id: 'window', kind: 'window', wall: ['room', 0], at: 0.3, width: 1.4, height: 2.2, sill: 0.2 });
  home.sun = { compass: 0, height: 12 };
}

const cutOut = (material: Record<string, unknown>): void => void Object.assign(material, { alphaMode: 'MASK' });

function noteWhatIsBuiltLate(): void {
  const built: string[] = [];
  const create = GPUDevice.prototype.createRenderPipeline;
  GPUDevice.prototype.createRenderPipeline = function (wanted) {
    if (document.documentElement.dataset['state'] === 'ready') built.push(wanted.label ?? '');
    return create.call(this, wanted);
  };
  Object.assign(globalThis, { built });
}

const listBuiltLate = (page: Page): Promise<readonly string[]> => page.evaluate(() => (globalThis as unknown as { built: string[] }).built);

for (const [name, items] of CASES) test(`with ${name}, everything is built before the walk starts`, async () => {
  const browser = await openHidden();
  try {
    await copyHome('door-ahead', (home) => furnish(home, items), async (folder) => {
      await mkdir(join(folder, 'models'));
      await writeFile(join(folder, 'models/test-table.json'), await readFile(`${MODELS}/test-table.json`));
      await writeFile(join(folder, 'models/test-table.glb'), changeMaterials(await readFile(`${MODELS}/test-table.glb`), cutOut));
      const served = await serveHome(folder);
      try {
        const page = await browser.newPage({ viewport: SIZE });
        await page.addInitScript(noteWhatIsBuiltLate);
        await page.goto(served.address);
        await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
        await photographStill(page);
        await page.keyboard.press('e');
        await expect(page.locator('#door')).toHaveText('Close the door (E)');
        await photographStill(page);
        for (let turn = 0; turn < 6; turn += 1) {
          await page.mouse.move(200, 360);
          await page.mouse.down();
          await page.mouse.move(700, 360, { steps: 8 });
          await page.mouse.up();
        }
        await photographStill(page);
        expect(await listBuiltLate(page)).toEqual([]);
      } finally {
        await served.close();
      }
    });
  } finally {
    await browser.close();
  }
});
