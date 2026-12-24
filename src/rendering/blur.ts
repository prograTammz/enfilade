export type Ray = readonly [across: number, back: number, towards: number, blur: number];

export const SIDE = 256;
export const LEVELS = 6;

const RAYS = 64;

function turnBits(value: number): number {
  let [left, turned, step] = [value, 0, 0.5];
  while (left > 0) {
    turned += (left % 2) * step;
    left = Math.floor(left / 2);
    step /= 2;
  }
  return turned;
}

export function spreadRays(level: number): readonly Ray[] {
  const width = (level / (LEVELS - 1)) ** 4;
  const texel = (4 * Math.PI) / (6 * SIDE * SIDE);
  return Array.from({ length: RAYS }, (_, index): Ray => {
    const [turn, share] = [2 * Math.PI * ((index + 0.5) / RAYS), turnBits(index) + 0.5 / RAYS];
    const upright = Math.sqrt((1 - share) / (1 + (width - 1) * share));
    const leaning = Math.sqrt(1 - upright * upright);
    const [across, back, towards] = [2 * upright * leaning * Math.cos(turn), 2 * upright * leaning * Math.sin(turn), 2 * upright * upright - 1];
    const spread = width / (Math.PI * (upright * upright * (width - 1) + 1) ** 2);
    const covered = 4 / (RAYS * spread);
    return [across, back, towards, Math.max(0.5 * Math.log2(covered / texel) + 1, 0)];
  }).filter(([, , towards]) => towards > 0);
}
