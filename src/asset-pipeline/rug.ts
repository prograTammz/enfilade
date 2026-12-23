import { createNoise } from '../home-builder/seeded.ts';
import type { Rug } from '../scene-contract/home.ts';
import { buildSheet, type MadePart } from './made-shape.ts';

const STEP = 0.05;
const EDGE = [0, 0.08, 0.25, 0.5, 0.75, 1];
const WAVE = 0.18;
const UNEVEN = 0.08;
const WANDER = 0.006;

function stopsAlong(length: number, round: number): readonly number[] {
  const inner = length - round * 2;
  const steps = Math.max(Math.round(inner / STEP), 1);
  return [...EDGE.map((share) => share * round), ...Array.from({ length: steps - 1 }, (_, step) => round + (inner * (step + 1)) / steps), ...EDGE.toReversed().map((share) => length - share * round)];
}

export function makeRug({ width, depth, thickness, material }: Rug, seed: string): readonly MadePart[] {
  const noise = createNoise(seed);
  const [across, down] = [stopsAlong(width, thickness), stopsAlong(depth, thickness)];
  const rise = (from: number, length: number): number => {
    const inward = Math.min(from, length - from, thickness) / thickness;
    return Math.sqrt(1 - (1 - inward) * (1 - inward));
  };
  const top = buildSheet(
    material,
    across.length,
    down.length,
    (column, row) => {
      const [x, z] = [across[column]!, down[row]!];
      const height = thickness * Math.min(rise(x, width), rise(z, depth)) * (1 + UNEVEN * noise(x / WAVE, z / WAVE));
      const [pulledX, pulledZ] = [WANDER * noise(z / WAVE + 40, x), WANDER * noise(x / WAVE + 80, z)];
      return [x - width / 2 + pulledX, height, z - depth / 2 + pulledZ];
    },
    (column, row) => [across[column]!, down[row]!],
  );
  const [x, z] = [width / 2 - thickness, depth / 2 - thickness];
  const below = [-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z];
  return [top, { material, positions: below, normals: [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], places: [0, 0, width, 0, width, depth, 0, depth], indices: [0, 1, 2, 0, 2, 3] }];
}
