export const lengthOf = (...way: readonly number[]): number => Math.sqrt(way.reduce((sum, part) => sum + part * part, 0));
