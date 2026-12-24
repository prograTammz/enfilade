import * as THREE from 'three/webgpu';
import { expect, test } from 'vitest';
import { packProbes, sumBroadLight } from './probe-light.ts';
import { FACINGS, layOutProbes } from './probes.ts';

const ROOMS = [
  { id: 'main', outline: [[0, 0], [3, 0], [3, 2], [0, 2]], height: 2.5, floor: 'oak' },
  { id: 'side', outline: [[3.2, 0], [5, 0], [5, 2], [3.2, 2]], height: 2.5, floor: 'oak' },
] as const;
const WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

test('the broad light of a place keeps how bright it is and where it comes from, whatever its colour', () => {
  const layout = layOutProbes(ROOMS);
  const lean = [0.5, -0.2, 0.1] as const;
  const strengthAt = (place: number): number => 1 + (place % 7) / 7;
  const colour = [1.8, 0.8, 0.3] as const;
  const lights = Float32Array.from(layout.places.flatMap((_, place) => FACINGS.flatMap((facing) => colour.map((part) => part * strengthAt(place) * (1 + facing.reduce((sum, way, axis) => sum + way * lean[axis]!, 0))))));
  const packed = packProbes(layout, lights);
  const broad = sumBroadLight(new Uint16Array(packed.buffer), layout.size);
  const brightness = colour.reduce((sum, part, channel) => sum + part * WEIGHTS[channel]!, 0);
  const wanted = [1, ...lean].map((part) => part * brightness);
  expect(broad).toHaveLength(layout.cells.length * 4);
  layout.cells.forEach((place, cell) => {
    if (place < 0 || place >= layout.places.length) return;
    wanted.forEach((part, wave) => expect(THREE.DataUtils.fromHalfFloat(broad[cell * 4 + wave]!) / strengthAt(place)).toBeCloseTo(part, 2));
  });
});
