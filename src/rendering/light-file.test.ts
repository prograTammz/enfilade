import { describe, expect, test } from 'vitest';
import { packTexels, readLight, readLightKey, unpackColour, writeLight } from './light-file.ts';

const SIZE = 1024;

function likeARoom(size: number): Float32Array {
  const colours = new Float32Array(size * size * 3);
  let noise = 5;
  for (let texel = 0; texel < size * size; texel += 1) {
    noise = (noise * 1103515245 + 12345) % 2147483648;
    const [x, y] = [(texel % size) / size, Math.floor(texel / size) / size];
    const light = 6 * Math.exp(-4 * Math.hypot(x - 0.3, y - 0.6)) * (1 + (noise / 2147483648 - 0.5) * 0.02);
    colours.set([light, light * 0.9, light * 0.7], texel * 3);
  }
  return colours;
}

describe('the light file', () => {
  test('keeps every texel within 1%, in at most 4 MB', async () => {
    const colours = likeARoom(SIZE);
    const bytes = await writeLight({ key: 'k', size: SIZE, layers: [{ name: 'daylight', texels: packTexels(colours, 3) }] });
    const { layers } = await readLight(bytes);
    let worst = 0;
    layers[0]!.texels.forEach((packed, texel) => {
      const wanted = colours.subarray(texel * 3, texel * 3 + 3);
      const most = Math.max(...wanted);
      unpackColour(packed).forEach((part, channel) => (worst = Math.max(worst, Math.abs(part - wanted[channel]!) / most)));
    });
    expect(worst).toBeLessThan(0.01);
    expect(bytes.length).toBeLessThan(4_000_000);
  });

  test('keeps layers by name, from very dark to very bright', async () => {
    const day = packTexels(new Float32Array([0, 0, 0, 1e-4, 2e-4, 3e-4, 255.8, 1, 0.5, 60000, 100, 0]), 3);
    const lamp = packTexels(new Float32Array([1, 2, 3, 9, 4, 5, 6, 9, 7, 8, 9, 9, 511.6, 0, 0, 9]), 4);
    const bytes = await writeLight({ key: 'a1', size: 2, layers: [{ name: 'daylight', texels: day }, { name: 'lamp', texels: lamp }] });
    expect(await readLight(bytes)).toEqual({ key: 'a1', size: 2, layers: [{ name: 'daylight', texels: day }, { name: 'lamp', texels: lamp }] });
    expect(readLightKey(bytes)).toBe('a1');
    expect(unpackColour(day[0]!)).toEqual([0, 0, 0]);
    expect(unpackColour(day[1]!)[2]).toBeCloseTo(3e-4, 6);
    expect(unpackColour(day[2]!)[0] / 255.8).toBeCloseTo(1, 2);
    expect(unpackColour(lamp[3]!)[0] / 511.6).toBeCloseTo(1, 2);
  });

  test('turns what no light can be into darkness', () => {
    expect([...packTexels(new Float32Array([Number.NaN, -1, 0]), 3)]).toEqual([0]);
    expect(unpackColour(packTexels(new Float32Array([Infinity, 0, 0]), 3)[0]!)[0]).toBeGreaterThan(60000);
  });

  test('says when a file is cut off or something else', async () => {
    const bytes = await writeLight({ key: 'k', size: 1, layers: [{ name: 'daylight', texels: new Uint32Array(1) }] });
    await expect(readLight(bytes.subarray(0, -1))).rejects.toThrow(/damaged/);
    await expect(readLight(new TextEncoder().encode('something\nelse\n'))).rejects.toThrow(/not a light file/);
  });
});
