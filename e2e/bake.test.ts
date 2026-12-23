import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { bake } from '../src/agent-tools/bake.ts';
import { check } from '../src/agent-tools/check.ts';
import { openHidden } from '../src/agent-tools/shot.ts';
import { buildHome } from '../src/home-builder/build-home.ts';
import { facesOf, layOutLight } from '../src/home-builder/light-layout.ts';
import { readLight, unpackColour } from '../src/rendering/light-file.ts';
import { copyHome } from './homes.ts';

type Lights = ReadonlyMap<string, readonly number[]>;

test.describe.configure({ timeout: 120_000 });

async function bakeAndRead(folder: string, rays: number): Promise<Lights> {
  const [{ layers, size }, { home }] = await Promise.all([bake(folder, rays).then(readLight), check(folder)]);
  const faces = facesOf(buildHome(home!));
  const { places } = layOutLight(faces, size);
  return new Map(
    faces.map(({ id }) => {
      const { x, y, width, height } = places.get(id)!;
      const rows = Array.from({ length: height }, (_, row) => layers[0]!.texels.subarray((y + row) * size + x, (y + row) * size + x + width));
      return [id, rows.flatMap((row) => Array.from(row, (texel) => Math.max(...unpackColour(texel)))).filter((light) => light > 0)] as const;
    }),
  );
}

const average = (lights: readonly number[] = []): number => lights.reduce((sum, light) => sum + light, 0) / Math.max(lights.length, 1);

test('a sealed room stays black in every corner while the sun shines outside', () =>
  copyHome('door-ahead', () => {}, async (folder) => {
    const lights = await bakeAndRead(folder, 64);
    expect(average(lights.get('front-door/back'))).toBeGreaterThan(1);
    for (const [id, all] of lights) if (/^(entry|room)\/(floor|ceiling|wall)|inner-door/.test(id)) expect(all.reduce((most, light) => Math.max(most, light), 0), id).toBeLessThan(0.001);
  }));

test('the sky lights the room from the side where the picture shows it bright', async () => {
  const browser = await openHidden();
  const page = await browser.newPage();
  const picture = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(256, 128);
    const context = canvas.getContext('2d')!;
    context.fillRect(0, 0, 256, 128);
    context.fillStyle = 'white';
    context.fillRect(80, 0, 96, 128);
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer())];
  });
  await browser.close();
  const lightFrom = (compass: number): Promise<number> =>
    copyHome('sunny', (home) => Object.assign(home, { sun: { compass, height: 89 }, sky: { picture: 'sky/half.webp', sunAt: 180 } }), async (folder) => {
      await writeFile(join(folder, 'sky/half.webp'), new Uint8Array(picture));
      return average((await bakeAndRead(folder, 64)).get('room/floor'));
    });
  const [west, east] = [await lightFrom(270), await lightFrom(90)];
  expect(west).toBeGreaterThan(east * 5);
});

test('the usual bake is close to a much longer one', () =>
  copyHome('sunny', () => {}, async (folder) => {
    const [usual, long] = [await bakeAndRead(folder, 1024), await bakeAndRead(folder, 2048)];
    for (const id of ['room/floor', 'room/ceiling', 'room/wall-0', 'room/wall-1', 'room/wall-2']) {
      const [quick, wanted] = [usual.get(id)!, long.get(id)!];
      const apart = Math.sqrt(average(wanted.map((light, index) => (light - quick[index]!) ** 2))) / average(wanted);
      expect(quick).toHaveLength(wanted.length);
      expect(apart, id).toBeLessThan(0.025);
    }
  }));
