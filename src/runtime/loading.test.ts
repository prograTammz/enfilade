import { expect, test } from 'vitest';
import { createLoading } from './loading.ts';

test('progress only grows, follows the weights and ends at 1', async () => {
  const shares: number[] = [];
  const loading = createLoading({ small: 1, big: 3 }, (share) => shares.push(share));
  const [small, big] = await Promise.all([
    loading.run('small', () => 'a'),
    loading.run('big', async (tell) => {
      tell(0.5);
      await Promise.resolve();
      tell(0.2);
      return 'b';
    }),
  ]);
  expect([small, big]).toEqual(['a', 'b']);
  expect(shares).toEqual(shares.toSorted((a, b) => a - b));
  expect(shares[0]).toBeCloseTo(0.375);
  expect(shares.at(-1)).toBe(1);
});

test('a step that fails stops the loading and never counts as done', async () => {
  const shares: number[] = [];
  const loading = createLoading({ home: 1, picture: 1 }, (share) => shares.push(share));
  await loading.run('home', () => null);
  await expect(loading.run('picture', () => Promise.reject(new Error('No picture')))).rejects.toThrow('No picture');
  expect(shares.at(-1)).toBe(0.5);
});
