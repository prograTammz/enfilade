import { expect, test } from 'vitest';
import type { Lamp } from '../scene-contract/home.ts';
import { createSwitches } from './switches.ts';

const lampCalled = (id: string): Lamp => ({ id, room: 'room', at: [1, 1], height: 2, lumens: 1000, kelvin: 3000 }) as unknown as Lamp;
const create = (...on: readonly string[]): ReturnType<typeof createSwitches> => createSwitches({ lamps: ['reading', 'ceiling'].map(lampCalled), items: [] }, new Set(on));
const strengthsOf = ({ groups }: ReturnType<typeof create>): readonly number[] => groups.map(({ strength }) => strength.value.y);

test('a lamp fades with the time of day, and a lamp that stays on stays as bright', () => {
  const switches = create('ceiling');
  const full = strengthsOf(switches)[1]!;
  switches.turn(new Set(['reading', 'ceiling']), true);
  expect(strengthsOf(switches)).toEqual([0, full]);
  switches.fade(0.5);
  expect(strengthsOf(switches)[0]).toBeCloseTo(full / 2);
  expect(strengthsOf(switches)[1]).toBeCloseTo(full);
  switches.fade(1);
  expect(strengthsOf(switches)).toEqual([full, full]);
});

test('a switch pressed while the time changes works at once', () => {
  const switches = create();
  const full = strengthsOf(create('reading'))[0]!;
  switches.turn(new Set(['reading', 'ceiling']), true);
  switches.fade(0.5);
  switches.turn(new Set(['ceiling']));
  expect(strengthsOf(switches)[0]).toBe(0);
  switches.fade(0.8);
  expect(strengthsOf(switches)[0]).toBe(0);
  switches.fade(1);
  expect(strengthsOf(switches)).toEqual([0, full]);
});
