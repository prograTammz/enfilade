import { dot3, minus3, type Vec3 } from '../home-builder/surface.ts';
import type { Room } from '../scene-contract/home.ts';
import { isInside } from '../scene-contract/plan.ts';
import type { Colour, Sight } from './sights.ts';

export type { Colour } from './sights.ts';

export interface Eye {
  adapt(glance: Glance, seconds: number): Colour;
}

const USUAL_LIGHT = 3;
const BRIGHTNESS_SHARE = 0.7;
const COLOUR_SHARE = 0.7;
const [DIMMEST, BRIGHTEST] = [0.25, 2000];
const SECONDS_TO_HALF = 0.35;
const SEEN_SHARE = 0.6;
const ATTENTION = 6;
const WITHOUT_LIGHT: Colour = [2, 2, 2];

export const brightnessOf = ([red, green, blue]: Colour): number => red * 0.2126 + green * 0.7152 + blue * 0.0722;

const each = (colour: Colour, change: (part: number, channel: 0 | 1 | 2) => number): Colour => [change(colour[0], 0), change(colour[1], 1), change(colour[2], 2)];

export interface Look {
  readonly average: Colour;
  readonly sights: readonly Sight[];
  readonly lights: readonly Colour[];
}

export interface Glance {
  readonly position: Vec3;
  readonly yaw: number;
  readonly pitch: number;
}

export function lookAt({ average, sights, lights }: Look, { position, yaw, pitch }: Glance): Colour {
  const ahead: Vec3 = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  let [red, green, blue, total] = [0, 0, 0, 0];
  sights.forEach(({ at, facing, area }, index) => {
    const way = minus3(at, position);
    const far = Math.hypot(...way) || 1;
    const shown = (area * Math.max(-dot3(way, facing) / far, 0)) / (far * far + area / 2);
    const weight = shown * ((1 + dot3(way, ahead) / far) / 2) ** ATTENTION;
    const [r, g, b] = lights[index]!;
    [red, green, blue, total] = [red + Math.sqrt(r) * weight, green + Math.sqrt(g) * weight, blue + Math.sqrt(b) * weight, total + weight];
  });
  if (total === 0) return average;
  const seen: Colour = [(red / total) ** 2, (green / total) ** 2, (blue / total) ** 2];
  return each(average, (part, channel) => part * (1 - SEEN_SHARE) + seen[channel] * SEEN_SHARE);
}

export function chooseGain(light: Colour): Colour {
  const brightness = brightnessOf(light);
  if (brightness <= 0) return WITHOUT_LIGHT;
  const exposure = Math.min(Math.max((USUAL_LIGHT / brightness) ** BRIGHTNESS_SHARE, DIMMEST), BRIGHTEST);
  const towardsWhite = each(light, (part) => (brightness / Math.max(part, brightness * 0.2)) ** COLOUR_SHARE);
  const kept = brightness / brightnessOf(each(light, (part, channel) => part * towardsWhite[channel]));
  return each(towardsWhite, (part) => part * kept * exposure);
}

export function createEye(rooms: readonly Room[], lookIn: (room: string) => Look | null): Eye {
  let wanted = WITHOUT_LIGHT;
  let now: Colour | null = null;
  return {
    adapt(glance, seconds) {
      const [x, , z] = glance.position;
      const room = rooms.find(({ outline }) => isInside([x, z], outline));
      const look = room && lookIn(room.id);
      wanted = look ? chooseGain(lookAt(look, glance)) : wanted;
      const left = 0.5 ** (seconds / SECONDS_TO_HALF);
      const before = now ?? wanted;
      now = each(wanted, (part, channel) => part * (before[channel] / part) ** left);
      return now;
    },
  };
}
