export type Random = () => number;

export function createRandom(seed: string): Random {
  let state = 0x9e3779b9;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 0x01000193) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export type Noise = (x: number, y: number) => number;

export const ease = (share: number): number => share * share * (3 - 2 * share);

export function createNoise(seed: string): Noise {
  const random = createRandom(seed);
  const [first, second] = [Math.floor(random() * 65536), Math.floor(random() * 65536)];
  const at = (x: number, y: number): number => {
    let mixed = Math.imul(x + first, 0x27d4eb2d) ^ Math.imul(y + second, 0x165667b1);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b);
    return (((mixed ^ (mixed >>> 13)) >>> 0) / 2147483648) - 1;
  };
  return (x, y) => {
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const [right, down] = [ease(x - column), ease(y - row)];
    const top = at(column, row) + (at(column + 1, row) - at(column, row)) * right;
    const bottom = at(column, row + 1) + (at(column + 1, row + 1) - at(column, row + 1)) * right;
    return top + (bottom - top) * down;
  };
}
