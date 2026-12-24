import { expect, test } from '@playwright/test';
import { findPixel, spread, type Place } from './places.ts';
import { photograph, setTime, TEXTURE, type Paint } from './textured.ts';

test.describe.configure({ timeout: 120_000 });

type Change = (home: any) => void;

const COVERS = 1;
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

const painted = (part: 'floor' | 'walls', wear?: number): Change => (home) => {
  home.rooms[0][part] = 'painted';
  home.materials.push({ id: 'painted', colour: '#a09080', roughness: 0.9, texture: { folder: TEXTURE, covers: COVERS }, ...(wear === undefined ? {} : { wear }) });
  setTime(home, { id: 'cloudy', sky: home.sky });
};

const blotchy: Paint = (x, y) => {
  const light = Math.round(150 + 12 * Math.sin(x * 2 * Math.PI) * Math.cos(y * 2 * Math.PI));
  return [light, light, light];
};

test('a floor shows no pattern that comes back with every picture', async () => {
  const [from, at]: readonly [Place, Place] = [[2.5, 2.6, 3.9], [2.5, 0, 1.9]];
  const [columns, rows] = [spread(0.8, 4.2, 69), spread(1, 2.6, 17)];
  const lights = await photograph(painted('floor'), from, at, rows.flatMap((z) => columns.map((x): Place => [x, 0, z])), { colour: blotchy, isBaked: false });
  const period = Math.round(COVERS / (columns[1]! - columns[0]!));
  const detail = rows.map((_, row) => {
    const line = lights.slice(row * columns.length, (row + 1) * columns.length);
    return line.slice(period / 2, -period / 2).map((light, index) => light - mean(line.slice(index, index + period)));
  });
  const pairs = detail.flatMap((line) => line.slice(period).map((light, index) => [light, line[index]!] as const));
  const contrast = Math.sqrt(Math.max(mean(pairs.map(([a, b]) => a * b)), 0)) / mean(lights);
  expect(contrast, 'contrast of what comes back').toBeLessThan(0.02);
});

const stepsAt = async (distance: number, wear: number): Promise<number> => {
  const [from, at]: readonly [Place, Place] = [[2, 1.3, distance], [2, 1.3, 0]];
  const reach = distance * 0.25;
  const pixel = (2 * distance * Math.tan((31 * Math.PI) / 180)) / 720;
  const places = spread(-reach, reach, 40).flatMap((x) => spread(-reach, reach, 20).flatMap((y): readonly Place[] => [[2 + x, 1.3 + y, 0], [2 + x + pixel * 4, 1.3 + y, 0]]));
  expect(places.every((place) => findPixel(place, from, at))).toBe(true);
  const lights = await photograph(painted('walls', wear), from, at, places, { isBaked: false });
  return mean(lights.flatMap((light, index) => (index % 2 === 0 ? [Math.abs(light - lights[index + 1]!)] : [])));
};

test('close up a wall has fine grain, more with more wear, and from across the room it is calm', async () => {
  const [fresh, usual, worn, far] = [await stepsAt(0.3, 0), await stepsAt(0.3, 0.3), await stepsAt(0.3, 1), await stepsAt(3.5, 0.3)];
  expect(fresh).toBeLessThan(1);
  expect(usual).toBeGreaterThan(fresh + 2);
  expect(worn).toBeGreaterThan(usual * 1.5);
  expect(far).toBeLessThan(usual);
});
