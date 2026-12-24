import type { LightLayout } from '../home-builder/light-layout.ts';

const REACH = 4;
const SOFTNESS = 2;
const LARGEST_STEP = 0.12;

const ROUNDS_TO_FILL = 2;
const BURIED = 0.02;
const AROUND = [-1, 0, 1].flatMap((up) => [-1, 0, 1].map((across) => [across, up] as const)).filter(([across, up]) => across !== 0 || up !== 0);

const NEARBY = Array.from({ length: (REACH * 2 + 1) ** 2 }, (_, index) => {
  const [across, up] = [(index % (REACH * 2 + 1)) - REACH, Math.floor(index / (REACH * 2 + 1)) - REACH];
  return { across, up, weight: Math.exp(-(across ** 2 + up ** 2) / (2 * SOFTNESS ** 2)) };
});

const measureBrightness = (colours: Float32Array): Float32Array =>
  Float32Array.from({ length: colours.length / 3 }, (_, texel) => colours[texel * 3]! * 0.2126 + colours[texel * 3 + 1]! * 0.7152 + colours[texel * 3 + 2]! * 0.0722);

export function fillBuried(colours: Float32Array, { size, places }: LightLayout): Float32Array {
  let filled = colours;
  for (let round = 0; round < ROUNDS_TO_FILL; round += 1) {
    const [before, brightness] = [filled, measureBrightness(filled)];
    filled = Float32Array.from(before);
    for (const { x, y, width, height } of places.values()) {
      const isWithin = (column: number, row: number): boolean => column >= x && column < x + width && row >= y && row < y + height;
      for (let row = y; row < y + height; row += 1) {
        for (let column = x; column < x + width; column += 1) {
          const texel = row * size + column;
          let brightest = 0;
          for (const [across, up] of AROUND) if (isWithin(column + across, row + up)) brightest = Math.max(brightest, brightness[texel + up * size + across]!);
          if (brightness[texel]! >= brightest * BURIED) continue;
          const lit = AROUND.filter(([across, up]) => isWithin(column + across, row + up) && brightness[texel + up * size + across]! >= brightest * BURIED);
          for (let channel = 0; channel < 3; channel += 1) filled[texel * 3 + channel] = lit.reduce((sum, [across, up]) => sum + before[(texel + up * size + across) * 3 + channel]!, 0) / lit.length;
        }
      }
    }
  }
  return filled;
}

export function smoothLight(colours: Float32Array, { size, places }: LightLayout): Float32Array {
  const smooth = Float32Array.from(colours);
  const brightness = measureBrightness(colours);
  for (const { x, y, width, height } of places.values()) {
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) {
        const texel = row * size + column;
        const own = brightness[texel]!;
        if (own <= 0) continue;
        let [red, green, blue, total] = [0, 0, 0, 0];
        for (const { across, up, weight } of NEARBY) {
          if (column + across < x || column + across >= x + width || row + up < y || row + up >= y + height) continue;
          const other = texel + up * size + across;
          const light = brightness[other]!;
          if (light <= 0) continue;
          const share = weight * Math.exp(-(((light - own) / (own * LARGEST_STEP)) ** 2));
          red += colours[other * 3]! * share;
          green += colours[other * 3 + 1]! * share;
          blue += colours[other * 3 + 2]! * share;
          total += share;
        }
        smooth.set([red / total, green / total, blue / total], texel * 3);
      }
    }
  }
  return smooth;
}
