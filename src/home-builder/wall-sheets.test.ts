import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkHome } from '../scene-contract/check-home.ts';
import { sidesOf, distanceToSide, isInside } from '../scene-contract/plan.ts';
import { findHoles, holesInSide } from './openings.ts';
import { cross3, minus3, type Vec3 } from './surface.ts';
import { buildWallSheets } from './wall-sheets.ts';

test.each(['plain', 'slanted'])('in the %s home a sheet stands inside every wall, faces the room and leaves the openings free', (name) => {
  const { home } = checkHome(readFileSync(new URL(`../../homes/fixtures/${name}/home.json`, import.meta.url), 'utf8'));
  const corners = buildWallSheets(home!);
  const triangles = Array.from({ length: corners.length / 3 }, (_, index) => corners.slice(index * 3, index * 3 + 3) as unknown as readonly [Vec3, Vec3, Vec3]);
  let area = 0;
  for (const [a, b, c] of triangles) {
    const wide = cross3(minus3(b, a), minus3(c, a));
    const size = Math.hypot(...wide);
    area += size / 2;
    const middle = [0, 1, 2].map((axis) => (a[axis]! + b[axis]! + c[axis]!) / 3) as unknown as Vec3;
    expect(home!.rooms.some(({ outline }) => isInside([middle[0], middle[2]], outline))).toBe(false);
    const side = home!.rooms.flatMap(({ outline }) => sidesOf(outline)).toSorted((one, other) => distanceToSide([middle[0], middle[2]], one) - distanceToSide([middle[0], middle[2]], other))[0]!;
    expect(distanceToSide([middle[0], middle[2]], side)).toBeCloseTo(0.02);
    expect((wide[0] * side.outward[0] + wide[2] * side.outward[1]) / size).toBeCloseTo(-1);
  }
  const holes = findHoles(home!);
  const walls = home!.rooms.flatMap((room) => sidesOf(room.outline).map(({ length }, index) => length * room.height - holesInSide(holes, room, index).reduce((sum, { left, right, low, high }) => sum + (right - left) * (high - low), 0)));
  expect(area).toBeCloseTo(walls.reduce((sum, one) => sum + one, 0));
});
