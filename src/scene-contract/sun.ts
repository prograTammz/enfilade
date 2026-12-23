import type { Sun } from './home.ts';

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export function towardsSun({ compass, height }: Sun): readonly [x: number, y: number, z: number] {
  const level = Math.cos(radians(height));
  return [level * Math.sin(radians(compass)), Math.sin(radians(height)), -level * Math.cos(radians(compass))];
}
