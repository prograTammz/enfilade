import { expect, test } from '@playwright/test';
import { openHidden, takeShot } from '../src/agent-tools/shot.ts';
import { countDifferentPixels } from './pictures.ts';

const VIEW = { from: '0.6,0.6', look: '5,3', width: 1920, height: 1080 };

test('two pictures of the same place match, and another place differs', async () => {
  const home = 'homes/fixtures/plain';
  const [first, second, other] = await Promise.all([takeShot(home, VIEW), takeShot(home, VIEW), takeShot(home, { ...VIEW, look: '3,0' })]);
  const browser = await openHidden();
  try {
    const page = await browser.newPage();
    const same = await countDifferentPixels(page, first!, second!);
    expect(same.total).toBe(1920 * 1080);
    expect(same.different).toBeLessThanOrEqual(same.total * 0.001);
    const moved = await countDifferentPixels(page, first!, other!);
    expect(moved.different).toBeGreaterThan(moved.total * 0.2);
  } finally {
    await browser.close();
  }
});
