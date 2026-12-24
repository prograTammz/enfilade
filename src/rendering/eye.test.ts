import { describe, expect, test } from 'vitest';
import type { Room } from '../scene-contract/home.ts';
import { brightnessOf, chooseGain, createEye, lookAt, type Colour, type Glance, type Look } from './eye.ts';
import type { Sight } from './sights.ts';

const room = (id: string, left: number): Room => ({ id, outline: [[left, 0], [left + 3, 0], [left + 3, 3], [left, 3]], height: 2.6, floor: 'oak' });
const ROOMS = [room('bright', 0), room('dark', 3.12)];
const LIGHT = new Map<string, Colour>([['bright', [1.2, 1, 0.8]], ['dark', [0.12, 0.1, 0.08]]]);
const [BRIGHT, DOORWAY, DARK] = ([[1, 1.6, 1], [3.06, 1.6, 1], [4, 1.6, 1]] as const).map((position): Glance => ({ position, yaw: 0, pitch: 0 })) as [Glance, Glance, Glance];
const evenly = (id: string): Look => ({ average: LIGHT.get(id)!, sights: [], lights: [] });

const seen = (light: Colour): Colour => light.map((part, channel) => part * chooseGain(light)[channel]!) as unknown as Colour;

describe('the eye', () => {
  test('sees a dark room brighter than it is, but still darker than a bright one', () => {
    const [bright, dark] = [seen(LIGHT.get('bright')!), seen(LIGHT.get('dark')!)].map(brightnessOf) as [number, number];
    expect(dark / bright).toBeGreaterThan(0.3);
    expect(dark / bright).toBeLessThan(0.8);
  });

  test('takes away part of a colour cast, and leaves white light white', () => {
    const [red, , blue] = seen([2, 1, 0.5]);
    expect(red / blue).toBeGreaterThan(1.2);
    expect(red / blue).toBeLessThan(2.5);
    const [r, g, b] = chooseGain([0.7, 0.7, 0.7]);
    expect(r).toBeCloseTo(g);
    expect(g).toBeCloseTo(b);
  });

  test('stands no light at all, and light of a single colour', () => {
    expect(chooseGain([0, 0, 0])).toEqual([2, 2, 2]);
    for (const part of chooseGain([1, 0, 0])) expect(part).toBeLessThan(100);
  });

  test('is used to the first room at once, then adapts the same at any speed', () => {
    const after = (pictures: number): Colour => {
      const eye = createEye(ROOMS, evenly);
      expect(eye.adapt(BRIGHT, 0)).toEqual(chooseGain(LIGHT.get('bright')!));
      eye.adapt(DOORWAY, 0.1);
      let now: Colour = [0, 0, 0];
      for (let picture = 0; picture < pictures; picture += 1) now = eye.adapt(DARK, 0.5 / pictures);
      return now;
    };
    const [slow, fast] = [after(30), after(60)];
    slow.forEach((part, channel) => expect(part).toBeCloseTo(fast[channel]!, 6));
    expect(slow[1]).toBeGreaterThan(chooseGain(LIGHT.get('bright')!)[1] * 1.5);
    expect(slow[1]).toBeLessThan(chooseGain(LIGHT.get('dark')!)[1]);
  });

  test('is used to a room at once when time does not matter', () => {
    const eye = createEye(ROOMS, evenly);
    eye.adapt(BRIGHT, 0);
    eye.adapt(DARK, Infinity).forEach((part, channel) => expect(part).toBeCloseTo(chooseGain(LIGHT.get('dark')!)[channel]!));
  });
});

describe('what the eye looks at', () => {
  const sight = (at: Sight['at'], facing: Sight['facing'], area: number, isWindow = false): Sight => ({ at, facing, area, isWindow });
  const wall = (across: number, z: number, facing: 1 | -1): readonly Sight[] => [1, 2, 3, 4].map((x) => sight([x, across, z], [0, 0, facing], 2.6));
  const sights = [...wall(1.3, 0, 1), ...wall(1.3, 4, -1), sight([2.5, 1.4, 4], [0, 0, -1], 3, true)];
  const DIM: Colour = [0.3, 0.3, 0.3];
  const look: Look = { average: DIM, sights, lights: sights.map(({ isWindow }) => (isWindow ? [4, 4, 4] : DIM)) };
  const turnedTo = (degrees: number): number => brightnessOf(lookAt(look, { position: [2.5, 1.6, 2], yaw: (degrees * Math.PI) / 180, pitch: 0 }));

  test('a window ahead makes the room look brighter, and a window behind hardly counts', () => {
    expect(turnedTo(180) / 0.3).toBeGreaterThan(1.5);
    expect(turnedTo(0) / 0.3).toBeLessThan(1.1);
  });

  test('turning right round brightens once and darkens once, in small steps', () => {
    const found = Array.from({ length: 361 }, (_, degrees) => turnedTo(degrees));
    const steps = found.slice(1).map((light, index) => light / found[index]!);
    expect(Math.max(...steps)).toBeLessThan(1.02);
    expect(Math.min(...steps)).toBeGreaterThan(1 / 1.02);
    const turns = steps.filter((step, index) => index > 0 && (step - 1) * (steps[index - 1]! - 1) < 0);
    expect(turns.length).toBeLessThanOrEqual(2);
  });

  test('without anything to see it goes by the whole room', () => {
    expect(lookAt({ average: DIM, sights: [], lights: [] }, BRIGHT)).toEqual(DIM);
  });
});
