import { expect, test, type Browser } from '@playwright/test';
import { openHidden } from '../src/agent-tools/shot.ts';
import { lookAt, withHome, withoutTrim } from './homes.ts';
import { readPixels } from './pictures.ts';
import { brightness, dot, findPixel, SIZE, spread, type Place } from './places.ts';

const OUTER_WALL = 0.3;

interface Seen {
  readonly from: Place;
  readonly at: Place;
  readonly surfaces: readonly { readonly name: string; readonly normal: Place; readonly places: readonly Place[] }[];
}

interface SunCase {
  readonly home: string;
  readonly window: { readonly start: readonly [number, number]; readonly along: readonly [number, number]; readonly outward: readonly [number, number]; readonly width: number; readonly low: number; readonly high: number };
  readonly suns: readonly { readonly compass: number; readonly height: number }[];
  readonly views: readonly Seen[];
}

const CASES: readonly SunCase[] = [
  {
    home: 'plain',
    window: { start: [1.5, 0], along: [1, 0], outward: [0, -1], width: 2, low: 0.9, high: 2.3 },
    suns: [{ compass: 335, height: 22 }, { compass: 0, height: 34 }, { compass: 28, height: 48 }],
    views: [
      {
        from: [4.8, 2.4, 0.3],
        at: [1.6, 0.6, 3.2],
        surfaces: [
          { name: 'floor', normal: [0, 1, 0], places: spread(0.03, 4.4, 45).flatMap((x) => spread(0.6, 3.97, 35).map((z): Place => [x, 0, z])) },
          { name: 'far wall', normal: [0, 0, -1], places: spread(0.02, 4.6, 40).flatMap((x) => spread(0.02, 2.68, 30).map((y): Place => [x, y, 4])) },
          { name: 'side wall', normal: [1, 0, 0], places: [...spread(0.02, 1.9, 20), ...spread(3.2, 3.98, 10)].flatMap((z) => spread(0.02, 2.68, 30).map((y): Place => [0, y, z])) },
        ],
      },
      {
        from: [2.6, 1.2, 2.6],
        at: [4.6, 2.2, 4],
        surfaces: [
          { name: 'far wall below the ceiling and in the corner', normal: [0, 0, -1], places: [...spread(3, 4.99, 120).map((x): Place => [x, 2.693, 4]), ...spread(1.2, 2.69, 90).map((y): Place => [4.993, y, 4])] },
        ],
      },
    ],
  },
  {
    home: 'slanted',
    window: { start: [6.2 - 0.6 * 0.8262, 3 + 0.6 * 0.5633], along: [-0.8262, 0.5633], outward: [0.5633, 0.8262], width: 1.4, low: 0.8, high: 2.3 },
    suns: [{ compass: 128, height: 18 }, { compass: 146, height: 32 }, { compass: 165, height: 45 }],
    views: [
      {
        from: [4.2, 2.6, 4],
        at: [1.8, 0.5, 0.9],
        surfaces: [
          { name: 'floor', normal: [0, 1, 0], places: spread(0.03, 4.6, 45).flatMap((x) => spread(0.03, 3, 30).map((z): Place => [x, 0, z])) },
          { name: 'back wall', normal: [0, 0, 1], places: spread(0.02, 4.9, 45).flatMap((x) => spread(0.02, 2.98, 30).map((y): Place => [x, y, 0])) },
        ],
      },
      {
        from: [1.6, 1.4, 1.6],
        at: [0, 2.6, 0],
        surfaces: [
          { name: 'back wall below the ceiling and in the corner', normal: [0, 0, 1], places: [...spread(0.01, 1.4, 120).map((x): Place => [x, 2.993, 0]), ...spread(1.8, 2.99, 90).map((y): Place => [0.007, y, 0])] },
        ],
      },
    ],
  },
];

function shouldBeLit(place: Place, normal: Place, way: Place, { start, along, outward, width, low, high }: SunCase['window'], margin: number): boolean {
  if (dot(normal, way) <= 0) return false;
  const speed = way[0] * outward[0] + way[2] * outward[1];
  const depth = (place[0] - start[0]) * outward[0] + (place[2] - start[1]) * outward[1];
  return [0, OUTER_WALL].every((wall) => {
    const reach = (wall - depth) / speed;
    if (reach < 0) return false;
    const across = (place[0] + way[0] * reach - start[0]) * along[0] + (place[2] + way[2] * reach - start[1]) * along[1];
    const up = place[1] + way[1] * reach;
    return across > margin && across < width - margin && up > low + margin && up < high - margin;
  });
}

async function checkSun(browser: Browser, one: SunCase, sun: SunCase['suns'][number]): Promise<void> {
  const [turn, height] = [(sun.compass * Math.PI) / 180, (sun.height * Math.PI) / 180];
  const way: Place = [Math.cos(height) * Math.sin(turn), Math.sin(height), -Math.cos(height) * Math.cos(turn)];
  const page = await browser.newPage({ viewport: SIZE });
  await withHome(one.home, withoutTrim((home) => void Object.assign(home, { sun, items: [] })), async (address) => {
    for (const { from, at, surfaces } of one.views) {
      const picture = await lookAt(page, address, from, at);
      for (const { name, normal, places } of surfaces) {
        const seen = places.flatMap((place) => {
          const pixel = findPixel(place, from, at);
          const [surely, maybe] = [shouldBeLit(place, normal, way, one.window, 0.04), shouldBeLit(place, normal, way, one.window, -0.04)];
          return pixel && surely === maybe ? [{ place, pixel, isLit: surely }] : [];
        });
        const colours = await readPixels(page, picture, seen.map(({ pixel }) => pixel));
        const lit = seen.flatMap(({ place, isLit }, index) => (isLit ? [{ place, light: brightness(colours[index]!) }] : []));
        const dark = seen.flatMap(({ place, isLit }, index) => (isLit ? [] : [{ place, light: brightness(colours[index]!) }]));
        expect(dark.length, `${name}: places in the shade`).toBeGreaterThan(50);
        const brightestShade = dark.reduce((a, b) => (b.light > a.light ? b : a));
        if (lit.length === 0) {
          const usual = dark.map(({ light }) => light).toSorted((a, b) => a - b)[Math.floor(dark.length / 2)]!;
          expect(brightestShade.light, `${one.home}, sun ${JSON.stringify(sun)}, ${name}: light leaks in at ${brightestShade.place}`).toBeLessThan(usual + 25);
          continue;
        }
        const darkestSun = lit.reduce((a, b) => (b.light < a.light ? b : a));
        expect(darkestSun.light, `${one.home}, sun ${JSON.stringify(sun)}, ${name}: sun at ${darkestSun.place} against shade at ${brightestShade.place}`).toBeGreaterThan(brightestShade.light + 25);
      }
    }
  });
  await page.close();
}

for (const one of CASES) {
  test(`the sun falls through the window of the ${one.home} fixture where geometry says`, async () => {
    const browser = await openHidden();
    try {
      await Promise.all(one.suns.map((sun) => checkSun(browser, one, sun)));
    } finally {
      await browser.close();
    }
  });
}

test('a low sun draws no line below the ceiling', async () => {
  const browser = await openHidden();
  try {
    await Promise.all([[15, 10], [345, 7], [30, 12]].map(async ([compass, height]) => {
      const page = await browser.newPage({ viewport: SIZE });
      await withHome('plain', (home) => Object.assign(home, { sun: { compass, height }, items: [] }), async (address) => {
        const walls: readonly (readonly [string, Place, Place, (along: number, y: number) => Place])[] = [
          ['west', [1, 2.2, 2.5], [0, 2.69, 2.5], (along, y) => [0, y, along]],
          ['east', [4, 2.2, 2.5], [5, 2.69, 2.5], (along, y) => [5, y, along]],
          ['south', [2.5, 2.2, 3], [2.5, 2.69, 4], (along, y) => [along, y, 4]],
        ];
        for (const [name, from, at, place] of walls) {
          const picture = await lookAt(page, address, from, at);
          const rows = await Promise.all([spread(2.688, 2.699, 6), [2.64]].map((ups) => readPixels(page, picture, ups.flatMap((y) => spread(1.9, 3.1, 120).map((along) => findPixel(place(along, y), from, at)!)))));
          const [strip, below] = rows.map((colours) => colours.map(brightness)) as [number[], number[]];
          expect(Math.max(...strip), `sun ${compass}, ${height}, ${name} wall`).toBeLessThan(Math.max(...below) + 12);
        }
      });
      await page.close();
    }));
  } finally {
    await browser.close();
  }
});

test('opening a door lets the sun into the room behind it', async () => {
  const browser = await openHidden();
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const window = { id: 'window', kind: 'window', wall: ['room', 0], at: 0.3, width: 1.4, height: 2.2, sill: 0.2 };
    const letSunIn = (home: Record<string, unknown>): void => {
      home['openings'] = [...(home['openings'] as readonly unknown[]), window];
      home['sun'] = { compass: 0, height: 12 };
    };
    await withHome('door-ahead', letSunIn, async (address) => {
      await page.goto(address);
      await expect(page.locator('html')).toHaveAttribute('data-state', 'ready');
      await page.mouse.move(640, 700);
      await page.mouse.down();
      await page.mouse.move(640, 100, { steps: 6 });
      await page.mouse.up();
      const floor = spread(100, 1180, 40).flatMap((x) => spread(420, 700, 20).map((y) => [Math.round(x), Math.round(y)] as const));
      const lookDown = async (): Promise<readonly number[]> => (await readPixels(page, await page.screenshot(), floor)).map(brightness);
      const settle = async (last: string): Promise<void> => {
        const now = JSON.stringify(await lookDown());
        if (now !== last) await settle(now);
      };
      await settle('');
      const closed = await lookDown();
      const usual = closed.toSorted((a, b) => a - b)[Math.floor(closed.length / 2)]!;
      const sunnyShare = (lights: readonly number[]): number => lights.filter((light) => light > usual + 60).length / lights.length;
      expect(sunnyShare(closed)).toBeLessThan(0.02);
      await page.keyboard.press('e');
      await expect(page.locator('#door')).toHaveText('Close the door (E)');
      await expect.poll(async () => sunnyShare(await lookDown())).toBeGreaterThan(0.15);
    });
  } finally {
    await browser.close();
  }
});
