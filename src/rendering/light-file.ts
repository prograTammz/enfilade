export interface LightLayer {
  readonly name: string;
  readonly texels: Uint32Array<ArrayBuffer>;
  readonly isExact?: boolean;
}

export interface LightFile {
  readonly key: string;
  readonly size: number;
  readonly layers: readonly LightLayer[];
}

interface Header {
  readonly key: string;
  readonly size: number;
  readonly layers: readonly { readonly name: string; readonly bytes: number; readonly isExact: boolean }[];
}

const MARK = 'ENFILADE LIGHT 2';
const PLANES = 4;
const MANTISSA = 512;
const EXPONENT_BIAS = 24;
const LARGEST_EXPONENT = 31;
const BRIGHTEST = 65408;
const STEPS_PER_DOUBLING = 90;
const SHARES = 127;
const LUMA_PLANES = 2;
const CHANNELS = [0, 1, 2] as const;
const PLANES_PER_COLOUR = LUMA_PLANES + CHANNELS.length;

export function packColour(red: number, green: number, blue: number): number {
  const clean = [red, green, blue].map((part) => (part > 0 ? Math.min(part, BRIGHTEST) : 0)) as [number, number, number];
  const most = Math.max(...clean);
  if (most === 0) return 0;
  const guess = Math.max(Math.floor(Math.log2(most)) + 16, 0);
  const exponent = Math.min(Math.round(most / 2 ** (guess - EXPONENT_BIAS)) === MANTISSA ? guess + 1 : guess, LARGEST_EXPONENT);
  const [r, g, b] = clean.map((part) => Math.min(Math.round(part / 2 ** (exponent - EXPONENT_BIAS)), MANTISSA - 1)) as [number, number, number];
  return ((exponent << 27) | (b << 18) | (g << 9) | r) >>> 0;
}

export function unpackColour(packed: number): readonly [red: number, green: number, blue: number] {
  const step = 2 ** ((packed >>> 27) - EXPONENT_BIAS);
  return [(packed & 511) * step, ((packed >>> 9) & 511) * step, ((packed >>> 18) & 511) * step];
}

export function packTexels(colours: Float32Array, channels: 3 | 4): Uint32Array<ArrayBuffer> {
  return Uint32Array.from({ length: colours.length / channels }, (_, texel) => packColour(colours[texel * channels]!, colours[texel * channels + 1]!, colours[texel * channels + 2]!));
}

const guessFrom = (plane: Uint16Array, texel: number, wide: number): number => {
  const left = texel > 0 ? plane[texel - 1]! : 0;
  const above = texel >= wide ? plane[texel - wide]! : left;
  return left === 0 ? above : above === 0 ? left : (left + above) >> 1;
};

function foldPlane(plane: Uint16Array, wide: number, bytes: Uint8Array, isWide: boolean): void {
  for (let texel = 0; texel < plane.length; texel += 1) {
    const off = plane[texel]! - guessFrom(plane, texel, wide);
    const folded = off < 0 ? -off * 2 - 1 : off * 2;
    bytes[texel] = folded & 255;
    if (isWide) bytes[plane.length + texel] = folded >> 8;
  }
}

function unfoldPlane(bytes: Uint8Array, count: number, wide: number, isWide: boolean): Uint16Array {
  const plane = new Uint16Array(count);
  for (let texel = 0; texel < count; texel += 1) {
    const folded = bytes[texel]! | (isWide ? bytes[count + texel]! << 8 : 0);
    plane[texel] = guessFrom(plane, texel, wide) + (folded & 1 ? -((folded + 1) >> 1) : folded >> 1);
  }
  return plane;
}

const rowOf = (count: number, size: number): number => (count === size * size ? size : count);

function splitColours(texels: Uint32Array, wide: number): Uint8Array<ArrayBuffer> {
  const count = texels.length;
  const [luma, shares] = [new Uint16Array(count), CHANNELS.map(() => new Uint16Array(count))];
  for (let texel = 0; texel < count; texel += 1) {
    const packed = texels[texel]!;
    const [red, green, blue] = [packed & 511, (packed >>> 9) & 511, (packed >>> 18) & 511];
    const most = Math.max(red, green, blue);
    if (most === 0) continue;
    luma[texel] = Math.max(Math.round(((packed >>> 27) + Math.log2(most)) * STEPS_PER_DOUBLING), 0) + 1;
    shares[0]![texel] = Math.round((red / most) * SHARES);
    shares[1]![texel] = Math.round((green / most) * SHARES);
    shares[2]![texel] = Math.round((blue / most) * SHARES);
  }
  const bytes = new Uint8Array(count * PLANES_PER_COLOUR);
  foldPlane(luma, wide, bytes, true);
  shares.forEach((plane, channel) => foldPlane(plane, wide, bytes.subarray((LUMA_PLANES + channel) * count), false));
  return bytes;
}

function joinColours(bytes: Uint8Array, wide: number): Uint32Array<ArrayBuffer> {
  const count = bytes.length / PLANES_PER_COLOUR;
  const luma = unfoldPlane(bytes, count, wide, true);
  const [red, green, blue] = CHANNELS.map((channel) => unfoldPlane(bytes.subarray((LUMA_PLANES + channel) * count), count, wide, false)) as [Uint16Array, Uint16Array, Uint16Array];
  const most = Float64Array.from({ length: (LARGEST_EXPONENT + 9) * STEPS_PER_DOUBLING + 2 }, (_, step) => (step === 0 ? 0 : 2 ** ((step - 1) / STEPS_PER_DOUBLING)));
  const exponents = Uint32Array.from(most, (part) => Math.max(Math.ceil(Math.log2(Math.max(part, 1) / (MANTISSA - 1))), 0));
  const scales = Float64Array.from(most, (part, step) => part / 2 ** exponents[step]! / SHARES);
  const texels = new Uint32Array(count);
  for (let texel = 0; texel < count; texel += 1) {
    const step = luma[texel]!;
    if (step === 0) continue;
    const scale = scales[step]!;
    texels[texel] = ((exponents[step]! << 27) | (Math.round(blue[texel]! * scale) << 18) | (Math.round(green[texel]! * scale) << 9) | Math.round(red[texel]! * scale)) >>> 0;
  }
  return texels;
}

async function pass(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
}

function splitPlanes(texels: Uint32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(texels.length * PLANES);
  for (let plane = 0; plane < PLANES; plane += 1) {
    let before = 0;
    for (let texel = 0; texel < texels.length; texel += 1) {
      const now = (texels[texel]! >>> (plane * 8)) & 255;
      bytes[plane * texels.length + texel] = now - before;
      before = now;
    }
  }
  return bytes;
}

function joinPlanes(bytes: Uint8Array): Uint32Array<ArrayBuffer> {
  const texels = new Uint32Array(bytes.length / PLANES);
  for (let plane = 0; plane < PLANES; plane += 1) {
    let now = 0;
    for (let texel = 0; texel < texels.length; texel += 1) {
      now = (now + bytes[plane * texels.length + texel]!) & 255;
      texels[texel] = (texels[texel]! | (now << (plane * 8))) >>> 0;
    }
  }
  return texels;
}

export async function writeLight({ key, size, layers }: LightFile): Promise<Uint8Array<ArrayBuffer>> {
  const packed = await Promise.all(layers.map(({ texels, isExact }) => pass(isExact ? splitPlanes(texels) : splitColours(texels, rowOf(texels.length, size)), new CompressionStream('deflate-raw'))));
  const header: Header = { key, size, layers: layers.map(({ name, isExact = false }, index) => ({ name, bytes: packed[index]!.length, isExact })) };
  const words = new TextEncoder().encode(`${MARK}\n${JSON.stringify(header)}\n`);
  return new Uint8Array(await new Blob([words, ...packed]).arrayBuffer());
}

function readHeader(bytes: Uint8Array): { readonly header: Header; readonly end: number } {
  const first = bytes.indexOf(10);
  const end = bytes.indexOf(10, first + 1);
  const words = (from: number, to: number): string => new TextDecoder().decode(bytes.subarray(from, to));
  if (first < 0 || end < 0 || words(0, first) !== MARK) throw new Error('This is not a light file of this version of Enfilade.');
  return { header: JSON.parse(words(first + 1, end)) as Header, end: end + 1 };
}

export const readLightKey = (bytes: Uint8Array): string => readHeader(bytes).header.key;

export async function readLight(bytes: Uint8Array): Promise<LightFile> {
  const { header, end } = readHeader(bytes);
  const { key, size } = header;
  let start = end;
  const pieces = header.layers.map(({ name, bytes: length, isExact }) => {
    const piece = bytes.slice(start, start + length);
    start += length;
    return { name, piece, isExact };
  });
  if (start !== bytes.length) throw new Error('The light file is damaged. Bake the light again.');
  const layers = await Promise.all(pieces.map(async ({ name, piece, isExact }) => {
    const planes = await pass(piece, new DecompressionStream('deflate-raw'));
    return { name, isExact, texels: isExact ? joinPlanes(planes) : joinColours(planes, rowOf(planes.length / PLANES_PER_COLOUR, size)) };
  }));
  return { key, size, layers };
}
