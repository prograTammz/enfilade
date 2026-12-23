export type Size = readonly [width: number, height: number, depth: number];

const [SMALLEST, LARGEST] = [0.02, 3.5];
const UNITS = [
  { name: 'decimetres', scale: 0.1 },
  { name: 'centimetres', scale: 0.01 },
  { name: 'millimetres', scale: 0.001 },
  { name: 'inches', scale: 0.0254 },
] as const;

const USUAL_HEIGHTS: readonly (readonly [words: RegExp, low: number, high: number])[] = [
  [/coffee.?table/, 0.25, 0.6],
  [/bar.?stool/, 0.6, 1.2],
  [/stool|ottoman|pouf/, 0.25, 0.8],
  [/chair|bench/, 0.35, 1.5],
  [/sofa|couch|settee/, 0.5, 1.3],
  [/table|desk|console|sideboard|counter/, 0.3, 1.3],
  [/bed/, 0.25, 2.2],
  [/shelf|shelves|bookcase|wardrobe|cupboard|cabinet/, 0.2, 2.9],
  [/toilet|basin|sink|bath/, 0.1, 1.2],
  [/cup|mug|glass|bowl|plate|book|fruit|apple|lemon/, 0.01, 0.45],
];

const metres = (length: number): number => Number(length.toPrecision(3));
export const describeSize = (size: Size): string => `${size.map(metres).join(' x ')} m`;

function isLikely(name: string, size: Size): boolean {
  const largest = Math.max(...size);
  if (largest < SMALLEST || largest > LARGEST) return false;
  const usual = USUAL_HEIGHTS.find(([words]) => words.test(name.toLowerCase()));
  return !usual || (size[1] >= usual[1] && size[1] <= usual[2]);
}

export function findSizeWarning(name: string, size: Size): string | null {
  if (isLikely(name, size)) return null;
  const said = `${name} is ${describeSize(size)} (width, height, depth), which looks wrong.`;
  const units = UNITS.filter(({ scale }) => isLikely(name, [size[0] * scale, size[1] * scale, size[2] * scale]));
  if (units.length === 0) return `${said} Give its real height in metres, such as --height 0.9.`;
  const guesses = units.map(({ name: unit, scale }) => `${unit} (then it is ${metres(size[1] * scale)} m high)`).join(' or ');
  return `${said} It was probably made in ${guesses}. Give its real height in metres, such as --height ${metres(size[1] * units[0]!.scale)}.`;
}
