import { createNoise } from '../home-builder/seeded.ts';
import type { Rug } from '../scene-contract/home.ts';
import { buildSheet, type MadePart } from './made-shape.ts';

const STEP = 0.025;
const EDGE = [0, 0.08, 0.25, 0.5, 0.75, 1];
const WAVE = 0.18;
const TUFT = 0.045;
const UNEVEN = 0.1;
const WANDER = 0.006;
const FRAY = 0.005;
const CORNER = 0.07;
const ROUNDNESS = 0.85;

function stopsAlong(length: number, round: number): readonly number[] {
  const inner = length - round * 2;
  const steps = Math.max(Math.round(inner / STEP), 1);
  return [...EDGE.map((share) => share * round), ...Array.from({ length: steps - 1 }, (_, step) => round + (inner * (step + 1)) / steps), ...EDGE.toReversed().map((share) => length - share * round)];
}

function roundCorner(x: number, z: number, halfWidth: number, halfDepth: number): readonly [number, number] {
  const [across, down] = [(Math.abs(x) - halfWidth + CORNER) / CORNER, (Math.abs(z) - halfDepth + CORNER) / CORNER];
  if (across <= 0 || down <= 0) return [x, z];
  const pull = (1 - Math.max(across, down) / Math.sqrt(across * across + down * down)) * CORNER * ROUNDNESS;
  return [x - Math.sign(x) * across * pull, z - Math.sign(z) * down * pull];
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
      const height = thickness * Math.min(rise(x, width), rise(z, depth)) * (1 + UNEVEN * noise(x / WAVE, z / WAVE) + UNEVEN * noise(x / TUFT + 20, z / TUFT));
      const [pulledX, pulledZ] = [WANDER * noise(z / WAVE + 40, x) + FRAY * noise(z / TUFT + 60, x / TUFT), WANDER * noise(x / WAVE + 80, z) + FRAY * noise(x / TUFT + 90, z / TUFT)];
      const [roundX, roundZ] = roundCorner(x - width / 2, z - depth / 2, width / 2, depth / 2);
      return [roundX + pulledX, height, roundZ + pulledZ];
    },
    (column, row) => [across[column]!, down[row]!],
  );
  const [x, z] = [width / 2 - CORNER / 2, depth / 2 - CORNER / 2];
  const below = [-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z];
  return [{ ...top, feel: 'cloth' }, { material, positions: below, normals: [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], places: [0, 0, width, 0, width, depth, 0, depth], indices: [0, 1, 2, 0, 2, 3] }];
}
