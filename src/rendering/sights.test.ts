import { describe, expect, test } from 'vitest';
import { buildHome } from '../home-builder/build-home.ts';
import { facesOf, layOutLight } from '../home-builder/light-layout.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { packColour } from './light-file.ts';
import { averageLight, listSights } from './sights.ts';

const SIZE = 512;
const { home } = checkHome(JSON.stringify({
  format: 1,
  rooms: [{ id: 'room', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.5, floor: 'oak' }],
  openings: [{ id: 'window', kind: 'window', wall: ['room', 3], at: 1, width: 1.6, height: 1.5, sill: 0.6 }],
  items: [],
  materials: [{ id: 'oak', colour: '#806040', roughness: 0.7 }],
}));
const building = buildHome(home!);
const layout = layOutLight(facesOf(building), SIZE);
const sights = listSights('room', building, layout);

function paint(lightOf: (id: string) => number): Uint32Array {
  const texels = new Uint32Array(SIZE * SIZE);
  for (const [id, { x, y, width, height }] of layout.places) for (let row = y; row < y + height; row += 1) texels.fill(packColour(lightOf(id), lightOf(id), lightOf(id)), row * SIZE + x, row * SIZE + x + width);
  return texels;
}

describe('what there is to see in a room', () => {
  test('is as large as its floor, ceiling and walls, without the window', () => {
    const area = sights.all.filter(({ isWindow }) => !isWindow).reduce((sum, one) => sum + one.area, 0);
    expect(area / (2 * 20 + 2 * 9 * 2.5 - 1.6 * 1.5)).toBeCloseTo(1, 1);
  });

  test('has the window in its wall, facing the room, with the light that is outside', () => {
    const [window] = sights.all.filter(({ isWindow }) => isWindow);
    expect(window!.at[0]).toBeCloseTo(0);
    expect(window!.at[1]).toBeCloseTo(1.35);
    window!.facing.forEach((part, axis) => expect(part).toBeCloseTo([1, 0, 0][axis]!));
    const lights = sights.lightFrom(paint((id) => (id.includes('outside') ? 8 : 1)));
    expect(lights.at(-1)![1]).toBeCloseTo(8, 1);
    expect(lights[0]![1]).toBeCloseTo(1, 1);
  });

  test('averages by area', () => {
    const lights = sights.lightFrom(paint((id) => (id === 'room/floor' ? 2 : 0)));
    expect(averageLight(sights.all, lights)[1]).toBeCloseTo((2 * 20) / (2 * 20 + 45 - 2.4), 1);
  });
});
