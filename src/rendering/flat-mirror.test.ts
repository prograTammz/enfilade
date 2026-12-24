import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../home-builder/surface.ts';
import { findFlatMirrors, type Triangle } from './flat-mirror.ts';

const SILVER = { roughness: 0.03, metalness: 1 };

function sheet([a, b, c, d]: readonly Vec3[], look = SILVER): readonly Triangle[] {
  return [{ corners: [a!, b!, c!], ...look }, { corners: [a!, c!, d!], ...look }];
}

const upright = (width: number, tall: number, z: number): readonly Vec3[] => [[0, 1, z], [width, 1, z], [width, 1 + tall, z], [0, 1 + tall, z]];
const rounded = (corners: readonly Vec3[] = []): unknown => corners.map((corner) => corner.map((part) => Math.round(part * 1000) / 1000 + 0));

describe('finding the mirror in a shape', () => {
  test('finds the glass, and not its frame', () => {
    const frame = sheet(upright(1, 2, 0.02), { roughness: 0.4, metalness: 1 });
    expect(rounded(findFlatMirrors([...frame, ...sheet(upright(0.8, 1.5, 0.01))])[0])).toEqual([[0, 1, 0.01], [0.8, 1, 0.01], [0.8, 2.5, 0.01], [0, 2.5, 0.01]]);
  });

  test('sees one mirror in glass that is made of many small pieces', () => {
    const pieces = Array.from({ length: 10 }, (_, index) => sheet([[index / 10, 0, 0], [(index + 1) / 10, 0, 0.00002 * (index % 2)], [(index + 1) / 10, 1, 0], [index / 10, 1, 0]])).flat();
    expect(rounded(findFlatMirrors(pieces)[0])).toEqual([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
  });

  test('knows which side of a lying mirror faces up', () => {
    const [up] = findFlatMirrors(sheet([[0, 0.5, 1], [1, 0.5, 1], [1, 0.5, 0], [0, 0.5, 0]]));
    expect(rounded(up)).toEqual([[0, 0.5, 1], [1, 0.5, 1], [1, 0.5, 0], [0, 0.5, 0]]);
  });

  test('finds the front and the back of a pane, but not its thin sides or a smaller mirror', () => {
    const [front, small] = [upright(1, 2, 0.01), upright(0.5, 1, 0.5)];
    const back = upright(1, 2, 0).toReversed();
    const side: readonly Vec3[] = [[1, 1, 0.01], [1, 1, 0], [1, 3, 0], [1, 3, 0.01]];
    const found = findFlatMirrors([front, small, back, side].flatMap((corners) => sheet(corners)));
    expect(found.map(rounded)).toEqual([[[0, 1, 0.01], [1, 1, 0.01], [1, 3, 0.01], [0, 3, 0.01]], [[1, 1, 0], [0, 1, 0], [0, 3, 0], [1, 3, 0]]]);
  });

  test('takes nothing small, rough, painted or round for a mirror', () => {
    const ball = Array.from({ length: 64 }, (_, index) => [index, index + 1].map((step) => [Math.cos((step / 32) * Math.PI), Math.sin((step / 32) * Math.PI)] as const)).flatMap(([from, to]) => sheet([[from![0], 0, from![1]], [to![0], 0, to![1]], [to![0], 0.5, to![1]], [from![0], 0.5, from![1]]]));
    for (const shape of [sheet(upright(0.2, 0.2, 0)), sheet(upright(1, 1, 0), { roughness: 0.3, metalness: 1 }), sheet(upright(1, 1, 0), { roughness: 0.03, metalness: 0 }), ball, []]) expect(findFlatMirrors(shape)).toEqual([]);
  });
});
