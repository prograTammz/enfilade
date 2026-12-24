import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';

type InPage = typeof import('./in-page/light.ts');

export async function runInPage<Name extends keyof InPage>(folder: string, name: Name, inputs: Parameters<InPage[Name]>): Promise<Awaited<ReturnType<InPage[Name]>>> {
  const [served, browser] = await Promise.all([serveHome(folder), openHidden()]);
  try {
    const page = await browser.newPage();
    await page.goto(`${served.address}/bake.html`);
    await page.waitForFunction(() => document.documentElement.dataset['state'] === 'ready');
    const result = await page.evaluate(
      async ([wanted, values]) => {
        const load = (path: string): Promise<Record<string, (...all: readonly unknown[]) => Promise<unknown>>> => import(path);
        return (await load('/e2e/in-page/light.ts'))[wanted]!(...values);
      },
      [name, inputs] as const,
    );
    return result as Awaited<ReturnType<InPage[Name]>>;
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
}
