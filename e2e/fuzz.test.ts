import { expect, test } from '@playwright/test';
import { brightness, spread, type Place } from './places.ts';
import { see } from './see.ts';

const furnish = (home: any): void => {
  home.materials.push({ id: 'grey', colour: '#606060', roughness: 0.9, wear: 0 });
  home.sun = { compass: 180, height: 80 };
  home.rooms[0].floor = 'grey';
  home.items = [{ id: 'rug', make: { kind: 'rug', width: 1.4, depth: 1.4, thickness: 0.012, material: 'grey' }, room: 'main', at: [2.5, 1.6], turn: 0 }];
};

test('a rug is lighter than a floor of the same colour when seen along the ground, and alike from above', async () => {
  const patch = (x: number, y: number): readonly Place[] => spread(x - 0.3, x + 0.3, 12).flatMap((east) => spread(1.2, 2, 12).map((south): Place => [east, y, south]));
  const [onRug, onFloor] = [patch(2.5, 0.012), patch(3.7, 0)];
  const compare = async (from: Place): Promise<number> => {
    const lights = (await see(furnish, from, [3.1, 0, 1.6], [...onRug, ...onFloor])).map(brightness);
    const [rug, floor] = [lights.slice(0, onRug.length), lights.slice(onRug.length)].map((part) => part.reduce((sum, light) => sum + light, 0));
    return rug! / floor!;
  };
  const [above, along] = [await compare([3.1, 2.4, 1.7]), await compare([3.1, 0.3, 3.9])];
  expect(Math.abs(above - 1)).toBeLessThan(0.05);
  expect(along).toBeGreaterThan(above * 1.1);
});
