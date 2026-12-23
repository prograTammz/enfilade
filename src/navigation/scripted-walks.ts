import { findHoles, type Hole } from '../home-builder/openings.ts';
import { buildSolids, distanceToSolid, type Solid } from '../physics/solids.ts';
import { BODY, createWorld, STEP_SECONDS, type Body } from '../physics/world.ts';
import type { Home, Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, minus, sidesOf } from '../scene-contract/plan.ts';

export interface WalkReport {
  readonly walks: number;
  readonly snags: readonly string[];
  readonly deepestContact: number;
  readonly fingerprint: string;
}

interface Attempt {
  readonly name: string;
  readonly start: Point;
  readonly direction: Point;
  readonly stride: number;
  readonly through: (place: Point) => number;
}

const SLANTS = [-1.75, -0.6, 0, 0.6, 1.75];
const SPEEDS = [0.5, 1, 1.4, 2.2, 3.5];
const FARTHEST_START = 1.5;
const NEAREST_START = 0.4;
const CLEARANCE = BODY.radius + 0.02;
const THROUGH = 0.4;
const SNAG_SHARE = 0.1;
const SNAG_STEPS = 6;

const add = (place: Point, way: Point, distance: number): Point => [place[0] + way[0] * distance, place[1] + way[1] * distance];
const size = ([x, z]: Point): number => Math.sqrt(x * x + z * z);
const unit = (way: Point): Point => [way[0] / size(way), way[1] / size(way)];

function hasSpace(place: Point, { outline }: Room): boolean {
  return isInside(place, outline) && sidesOf(outline).every((side) => distanceToSide(place, side) >= CLEARANCE);
}

function planAttempts({ opening, room, near, far, beyond }: Hole): readonly Attempt[] {
  if (!beyond) return [];
  const middleOf = (ends: readonly [Point, Point]): Point => [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
  const wide = unit(minus(near[1], near[0]));
  const aim = opening.width / 2 - 0.2;
  const middle = middleOf([middleOf(near), middleOf(far)]);
  const outward = unit(minus(far[0], near[0]));
  return [
    { from: room, forward: outward },
    { from: beyond.room, forward: [-outward[0], -outward[1]] as Point },
  ].flatMap(({ from, forward }) =>
    SLANTS.flatMap((slant) =>
      SPEEDS.flatMap((speed) =>
        [-aim, aim].map((aside): Attempt => {
          const direction = unit(add(forward, wide, slant));
          const target = add(middle, wide, aside);
          let distance = FARTHEST_START;
          while (distance > NEAREST_START && !hasSpace(add(target, direction, -distance), from)) distance -= 0.05;
          const slanted = hasSpace(add(target, direction, -distance), from);
          const start = slanted ? add(target, direction, -distance) : add(middle, forward, -NEAREST_START - BODY.radius);
          return {
            name: `${opening.id} from ${from.id}, slant ${slant}, ${speed} m/s, ${aside < 0 ? 'left' : 'right'}`,
            start,
            direction: slanted ? direction : forward,
            stride: speed * STEP_SECONDS,
            through: (place) => minus(place, middle)[0] * forward[0] + minus(place, middle)[1] * forward[1],
          };
        }),
      ),
    ),
  );
}

function attempt(body: Body, solids: readonly Solid[], { start, direction, stride, through }: Attempt): { readonly snagged: boolean; readonly deepest: number } {
  body.placeAt(...start);
  let slowSteps = 0;
  let deepest = 0;
  for (let step = 0; step < Math.ceil((4 * FARTHEST_START) / stride); step += 1) {
    const before = body.feet;
    body.step(direction[0] * stride, direction[1] * stride);
    const [x, , z] = body.feet;
    for (const solid of solids) deepest = Math.max(deepest, BODY.radius - distanceToSolid([x, z], solid));
    if (through([x, z]) > THROUGH) return { snagged: false, deepest };
    slowSteps = size([x - before[0], z - before[2]]) < stride * SNAG_SHARE ? slowSteps + 1 : 0;
    if (slowSteps >= SNAG_STEPS) break;
  }
  return { snagged: true, deepest };
}

function createFingerprint(): { add(value: number): void; read(): string } {
  let hash = 0x811c9dc5;
  const bytes = new DataView(new ArrayBuffer(8));
  return {
    add(value) {
      bytes.setFloat64(0, value);
      for (let index = 0; index < 8; index += 1) hash = Math.imul(hash ^ bytes.getUint8(index), 0x01000193) >>> 0;
    },
    read: () => hash.toString(16).padStart(8, '0'),
  };
}

export async function walkThroughOpenings(home: Home): Promise<Readonly<Record<string, WalkReport>>> {
  const holes = findHoles(home);
  const solids = buildSolids(home, holes);
  const { body } = await createWorld(solids);
  const inTheWay = solids.filter(({ id, centre, half }) => id !== 'ground' && centre[1] - half[1] < BODY.height);
  const reports = holes
    .filter(({ opening, beyond }) => opening.kind !== 'window' && beyond)
    .map((hole) => {
      const attempts = planAttempts(hole);
      const fingerprint = createFingerprint();
      const results = attempts.map((one) => {
        const result = attempt(body, inTheWay, one);
        body.feet.forEach(fingerprint.add);
        return { ...result, name: one.name };
      });
      const report = { walks: attempts.length, snags: results.filter(({ snagged }) => snagged).map(({ name }) => name), deepestContact: Math.max(...results.map(({ deepest }) => deepest)), fingerprint: fingerprint.read() };
      return [hole.opening.id, report] as const;
    });
  return Object.fromEntries(reports);
}
