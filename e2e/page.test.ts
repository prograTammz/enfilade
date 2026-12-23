import { expect, test } from '@playwright/test';
import { serveHome } from '../src/agent-tools/serve.ts';
import { openHidden } from '../src/agent-tools/shot.ts';

test('says clearly that WebGPU is missing, or has no graphics chip to use', async () => {
  const [served, browser] = await Promise.all([serveHome('homes/fixtures/plain'), openHidden()]);
  try {
    const [without, unusable] = await Promise.all([browser.newPage(), browser.newPage()]);
    await without.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { value: undefined }));
    await unusable.addInitScript(() => Object.defineProperty(GPU.prototype, 'requestAdapter', { value: async () => null }));
    await Promise.all([without.goto(served.address), unusable.goto(served.address)]);
    await expect(without.locator('#message')).toContainText('has no WebGPU');
    await expect(unusable.locator('#message')).toContainText('found no graphics chip it can use');
  } finally {
    await Promise.all([browser.close(), served.close()]);
  }
});

test('serves the home and nothing outside its folder', async () => {
  const served = await serveHome('homes/fixtures/plain');
  try {
    const ask = async (path: string): Promise<number> => (await fetch(`${served.address}/home/${path}`)).status;
    expect(await ask('home.json')).toBe(200);
    expect(await ask('..%2Fslanted%2Fhome.json')).toBe(404);
    expect(await ask('..%2F..%2F..%2Fpackage.json')).toBe(404);
  } finally {
    await served.close();
  }
});
