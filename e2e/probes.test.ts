import { expect, test } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import type { Compared } from './in-page/light.ts';
import { withHome } from './homes.ts';

test.describe.configure({ timeout: 120_000 });

type InPage = typeof import('./in-page/light.ts');

async function runInPage<Name extends keyof InPage>(fixture: string, change: (home: Record<string, unknown>) => void, name: Name, inputs: Parameters<InPage[Name]>): Promise<Awaited<ReturnType<InPage[Name]>>> {
  const browser = await openHidden();
  let result: Awaited<ReturnType<InPage[Name]>>;
  try {
    const page = await browser.newPage();
    await withHome(fixture, change, async (address) => {
      await page.goto(`${address}/bake.html`);
      await page.waitForFunction(() => document.documentElement.dataset['state'] === 'ready');
      result = (await page.evaluate(
        async ([wanted, values]) => {
          const load = (path: string): Promise<Record<string, (...all: readonly unknown[]) => Promise<unknown>>> => import(path);
          return (await load('/e2e/in-page/light.ts'))[wanted]!(...values);
        },
        [name, inputs] as const,
      )) as typeof result;
    });
  } finally {
    await browser.close();
  }
  return result!;
}

const farthest = ({ wanted, found }: Compared): number => Math.max(...wanted.map((light, index) => Math.abs(found[index]! / light - 1)));

test('a point on a surface gets the light that is painted there', async () => {
  const seen = await runInPage('sunny', () => {}, 'comparePaintedWithPoints', [
    [['room/floor', [1, 0, 1]], ['room/floor', [2.5, 0, 2]], ['room/floor', [4, 0, 3.2]], ['room/wall-0', [1, 0.6, 0]], ['room/wall-0', [2.5, 1.4, 0]], ['room/wall-0', [4, 2.2, 0]]],
    256,
  ]);
  expect(seen.found).toHaveLength(18);
  expect(farthest(seen)).toBeLessThan(0.06);
});
