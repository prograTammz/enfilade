import { expect, test } from 'vitest';
import { wayOf } from './turn.ts';

test.each([[0, [1, 0]], [90, [0, 1]], [180, [-1, 0]], [-90, [0, -1]], [360, [1, 0]]])('a turn of %s degrees is exact', (turn, [x, z]) => {
  expect(wayOf(turn)[0]).toBeCloseTo(x!, 15);
  expect(wayOf(turn)[1]).toBeCloseTo(z!, 15);
});

test('every other turn is right to a billionth', () => {
  for (let turn = -360; turn <= 360; turn += 7.3) {
    const [x, z] = wayOf(turn);
    expect(Math.abs(x - Math.cos((turn * Math.PI) / 180))).toBeLessThan(1e-9);
    expect(Math.abs(z - Math.sin((turn * Math.PI) / 180))).toBeLessThan(1e-9);
  }
});
