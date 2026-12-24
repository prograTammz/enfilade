import type { Home } from '../scene-contract/home.ts';
import { chooseTime, groupLamps, type Daytime, type LampGroup } from '../scene-contract/lamps.ts';

export type LightPart = { readonly file: string; readonly time: Daytime } | { readonly file: string; readonly groups: readonly LampGroup[] };

export const LIGHT_FOLDER = 'light/';

export function listLightParts(home: Pick<Home, 'times' | 'lamps'>, times: readonly Daytime[] = home.times.map(({ id }) => chooseTime(home, id))): readonly LightPart[] {
  const bright = times.filter(({ sun, sky }) => sun || sky).map((time) => ({ file: `${LIGHT_FOLDER}at-${time.id}.bin`, time }));
  return [...bright, ...(home.lamps.length > 0 ? [{ file: `${LIGHT_FOLDER}lamps.bin`, groups: groupLamps(home.lamps) }] : [])];
}
