import { readFile } from 'node:fs/promises';
import { check } from '../src/agent-tools/check.ts';
import { buildHome } from '../src/home-builder/build-home.ts';
import { facesOf, layOutLight, lightCoordinates } from '../src/home-builder/light-layout.ts';
import type { Vec3 } from '../src/home-builder/surface.ts';
import { readLight, unpackColour } from '../src/rendering/light-file.ts';
import { bakeInto } from './homes.ts';

export type Lights = ReadonlyMap<string, readonly number[]>;

export interface Baked {
  readonly lights: Lights;
  colourAt(surface: string, place: Vec3): readonly [red: number, green: number, blue: number];
}

export const average = (lights: readonly number[] = []): number => lights.reduce((sum, light) => sum + light, 0) / Math.max(lights.length, 1);

export async function bakeAndRead(folder: string, rays: number): Promise<Baked> {
  const [[file], { home }] = await Promise.all([bakeInto(folder, rays), check(folder)]);
  const { layers, size } = await readLight(await readFile(file!));
  const faces = facesOf(buildHome(home!));
  const layout = layOutLight(faces, size);
  const { texels } = layers[0]!;
  const lights = new Map(
    faces.map(({ id }) => {
      const { x, y, width, height } = layout.places.get(id)!;
      const rows = Array.from({ length: height }, (_, row) => texels.subarray((y + row) * size + x, (y + row) * size + x + width));
      return [id, rows.flatMap((row) => Array.from(row, (texel) => Math.max(...unpackColour(texel)))).filter((light) => light > 0)] as const;
    }),
  );
  return {
    lights,
    colourAt(id, place) {
      const [column, row] = lightCoordinates(faces.find((face) => face.id === id)!, layout, place).map((share) => Math.floor(share * size)) as [number, number];
      return unpackColour(texels[row * size + column]!);
    },
  };
}
