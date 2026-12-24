import type { Colour } from './eye.ts';

const [WARMEST, EMBER, NEUTRAL] = [1667, 2222, 4000];

const along = (parts: readonly number[], value: number): number => parts.reduce((sum, part) => sum * value + part, 0);

export function findLampColour(kelvin: number): Colour {
  const warmth = Math.max(kelvin, WARMEST);
  const x = along(warmth < NEUTRAL ? [-0.2661239e9, -0.2343589e6, 0.8776956e3, 0.17991] : [-3.0258469e9, 2.1070379e6, 0.2226347e3, 0.24039], 1 / warmth);
  const y = along(warmth < EMBER ? [-1.1063814, -1.3481102, 2.18555832, -0.20219683] : warmth < NEUTRAL ? [-0.9549476, -1.37418593, 2.09137015, -0.16748867] : [3.081758, -5.8733867, 3.75112997, -0.37001483], x);
  const [across, deep] = [x / y, (1 - x - y) / y];
  const [red, green, blue] = [3.2406 * across - 1.5372 - 0.4986 * deep, -0.9689 * across + 1.8758 + 0.0415 * deep, 0.0557 * across - 0.204 + 1.057 * deep].map((part) => Math.max(part, 0)) as [number, number, number];
  const brightness = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  return [red / brightness, green / brightness, blue / brightness];
}
