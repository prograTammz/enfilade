import { expect, test } from 'vitest';
import { describeGpu } from './gpu.ts';

test('names a real GPU and does not call it software', () => {
  const info = { vendor: 'apple', architecture: 'metal-3', description: '' };
  expect(describeGpu(info)).toEqual({ name: 'apple metal-3', software: false });
});

test('recognises a software GPU by name', () => {
  const info = { vendor: 'google', architecture: 'swiftshader', description: '' };
  expect(describeGpu(info).software).toBe(true);
});

test('recognises a software GPU by the fallback flag', () => {
  const info = { vendor: 'other', architecture: '', description: '', isFallbackAdapter: true };
  expect(describeGpu(info).software).toBe(true);
});

test('still gives a name when the browser hides every detail', () => {
  const info = { vendor: '', architecture: '', description: '' };
  expect(describeGpu(info).name).toBe('unnamed GPU');
});
