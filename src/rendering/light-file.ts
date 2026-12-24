export interface LightLayer {
  readonly name: string;
  readonly texels: Uint32Array<ArrayBuffer>;
}

export interface LightFile {
  readonly key: string;
  readonly size: number;
  readonly layers: readonly LightLayer[];
}

interface Header {
  readonly key: string;
  readonly size: number;
  readonly layers: readonly { readonly name: string; readonly bytes: number }[];
}

export const LIGHT_FILE = 'light.bin';
export const DAYLIGHT = 'daylight';
export const DAYLIGHT_PROBES = 'daylight-probes';

const MARK = 'ENFILADE LIGHT 1';
const PLANES = 4;
const MANTISSA = 512;
const EXPONENT_BIAS = 24;
const LARGEST_EXPONENT = 31;
const BRIGHTEST = 65408;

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
  const packed = await Promise.all(layers.map(({ texels }) => pass(splitPlanes(texels), new CompressionStream('deflate-raw'))));
  const header: Header = { key, size, layers: layers.map(({ name }, index) => ({ name, bytes: packed[index]!.length })) };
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
  const pieces = header.layers.map(({ name, bytes: length }) => {
    const piece = bytes.slice(start, start + length);
    start += length;
    return { name, piece };
  });
  if (start !== bytes.length) throw new Error('The light file is damaged. Bake the light again.');
  const layers = await Promise.all(pieces.map(async ({ name, piece }) => ({ name, texels: joinPlanes(await pass(piece, new DecompressionStream('deflate-raw'))) })));
  return { key, size, layers };
}
