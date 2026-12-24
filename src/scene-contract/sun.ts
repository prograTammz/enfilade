import type { Sun } from './home.ts';
import { wayOf } from './turn.ts';

export function towardsSun({ compass, height }: Sun): readonly [x: number, y: number, z: number] {
  const [[level, rise], [ahead, aside]] = [wayOf(height), wayOf(compass)];
  return [level * aside, rise, -level * ahead];
}
