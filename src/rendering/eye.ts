import type { LightLayout } from '../home-builder/light-layout.ts';
import type { Surface, Vec3 } from '../home-builder/surface.ts';
import type { Room } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import { unpackColour } from './light-file.ts';

export type Colour = readonly [red: number, green: number, blue: number];

export interface Eye {
  adapt(position: Vec3, seconds: number): Colour;
}

const USUAL_LIGHT = 3;
const BRIGHTNESS_SHARE = 0.7;
const COLOUR_SHARE = 0.7;
const [DIMMEST, BRIGHTEST] = [0.25, 12];
const SECONDS_TO_HALF = 0.35;
const WITHOUT_LIGHT: Colour = [2, 2, 2];

export const brightnessOf = ([red, green, blue]: Colour): number => red * 0.2126 + green * 0.7152 + blue * 0.0722;

const each = (colour: Colour, change: (part: number, channel: 0 | 1 | 2) => number): Colour => [change(colour[0], 0), change(colour[1], 1), change(colour[2], 2)];

export function averageLight(room: string, surfaces: readonly Surface[], { size, places }: LightLayout, texels: Uint32Array): Colour {
  const sum = [0, 0, 0] as [number, number, number];
  let count = 0;
  for (const { id } of surfaces.filter((surface) => surface.room === room && ['floor', 'ceiling', 'wall'].includes(surface.part))) {
    const { x, y, width, height } = places.get(id)!;
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) {
        const texel = texels[row * size + column]!;
        if (texel === 0) continue;
        unpackColour(texel).forEach((part, channel) => (sum[channel as 0 | 1 | 2] += part));
        count += 1;
      }
    }
  }
  return each(sum, (part) => part / Math.max(count, 1));
}

export function chooseGain(light: Colour): Colour {
  const brightness = brightnessOf(light);
  if (brightness <= 0) return WITHOUT_LIGHT;
  const exposure = Math.min(Math.max((USUAL_LIGHT / brightness) ** BRIGHTNESS_SHARE, DIMMEST), BRIGHTEST);
  const towardsWhite = each(light, (part) => (brightness / Math.max(part, brightness * 0.2)) ** COLOUR_SHARE);
  const kept = brightness / brightnessOf(each(light, (part, channel) => part * towardsWhite[channel]));
  return each(towardsWhite, (part) => part * kept * exposure);
}

export function createEye(rooms: readonly Room[], lightIn: ReadonlyMap<string, Colour>): Eye {
  const gains = new Map([...lightIn].map(([id, light]) => [id, chooseGain(light)]));
  let wanted = WITHOUT_LIGHT;
  let now: Colour | null = null;
  return {
    adapt([x, , z], seconds) {
      const room = rooms.find(({ outline }) => isInside([x, z], outline));
      wanted = (room && gains.get(room.id)) ?? wanted;
      const left = 0.5 ** (seconds / SECONDS_TO_HALF);
      const before = now ?? wanted;
      now = each(wanted, (part, channel) => part * (before[channel] / part) ** left);
      return now;
    },
  };
}
