import { describe, expect, test } from 'vitest';
import { findSizeWarning, type Size } from './real-size.ts';

describe('real sizes', () => {
  test.each<[string, Size]>([
    ['dining_chair', [0.43, 0.96, 0.54]],
    ['sofa', [1.8, 0.71, 0.82]],
    ['coffee-table', [1.2, 0.4, 0.7]],
    ['bookshelf', [1.1, 2.14, 0.5]],
    ['lemon', [0.07, 0.07, 0.1]],
    ['tall plant', [0.6, 1.35, 0.6]],
    ['rug', [3.2, 0.03, 2.2]],
  ])('says nothing about an ordinary %s', (name, size) => {
    expect(findSizeWarning(name, size)).toBeNull();
  });

  test('warns about a chair 4 m tall and asks for its height', () => {
    expect(findSizeWarning('chair', [2, 4, 2])).toMatch(/chair is 2 x 4 x 2 m.*looks wrong.*--height/);
  });

  test('warns about a chair that is an ordinary size for a cupboard', () => {
    expect(findSizeWarning('chair', [1, 2.4, 1])).toMatch(/looks wrong/);
    expect(findSizeWarning('cupboard', [1, 2.4, 1])).toBeNull();
  });

  test.each<[string, string, Size, string]>([
    ['decimetres', 'bookshelf', [11, 21.4, 5], '2.14'],
    ['centimetres', 'chair', [43, 96, 54], '0.96'],
    ['millimetres', 'chair', [430, 960, 540], '0.96'],
    ['inches', 'vase', [6, 12, 6], '0.305'],
  ])('recognises %s in the size of a %s and gives the height to use', (unit, name, size, height) => {
    expect(findSizeWarning(name, size)).toMatch(new RegExp(`${unit} \\(then it is ${height} m high\\)`));
  });

  test('names every unit that fits when more than one does', () => {
    expect(findSizeWarning('chair', [17, 38, 21])).toMatch(/centimetres \(then it is 0.38 m high\) or inches \(then it is 0.965 m high\)/);
  });

  test('warns about something too small to see, whatever its name', () => {
    expect(findSizeWarning('thing', [0.0004, 0.0009, 0.0005])).toMatch(/looks wrong.*--height/);
  });
});
