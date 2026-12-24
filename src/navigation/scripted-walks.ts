import { findHoles } from '../home-builder/openings.ts';
import { buildLeaf, type MovingDoor } from '../physics/doors.ts';
import { buildSolids, distanceToSolid, type Obstacle } from '../physics/solids.ts';
import { BODY, createWorld, reachesBody, STEP_SECONDS, type World } from '../physics/world.ts';
import { findSwing } from '../scene-contract/doors.ts';
import type { Home, Point, Room } from '../scene-contract/home.ts';
import { distanceToSide, isInside, minus, sidesOf } from '../scene-contract/plan.ts';

export interface WalkReport {
  readonly walks: number;
  readonly snags: readonly string[];
  readonly deepestContact: number;
  readonly fingerprint: string;
}

export interface Gap {
  readonly id: string;
  readonly width: number;
  readonly from: Room;
  readonly to: Room;
  readonly near: readonly [Point, Point];
  readonly far: readonly [Point, Point];
}

interface Attempt {
  readonly name: string;
  readonly start: Point;
  readonly route: readonly Point[];
  readonly stride: number;
  readonly past: (place: Point) => boolean;
}

const SLANTS = [-1.75, -0.6, 0, 0.6, 1.75];
const SPEEDS = [0.5, 1, 1.4, 2.2, 3.5];
const FARTHEST_START = 1.5;
const NEAREST_START = 0.4;
const CLEARANCE = BODY.radius + 0.02;
const WELL_PAST = 0.34;
const SNAG_SHARE = 0.1;
const SNAG_STEPS = 6;
const ARRIVED = 0.08;
const AROUND_LEAF = 0.4;
const LONGEST_WAIT_STEPS = 120;

const add = (place: Point, way: Point, distance: number): Point => [place[0] + way[0] * distance, place[1] + way[1] * distance];
const size = ([x, z]: Point): number => Math.sqrt(x * x + z * z);
const unit = (way: Point): Point => [way[0] / size(way), way[1] / size(way)];

function hasSpace(place: Point, { outline }: Room, furniture: readonly Obstacle[]): boolean {
  return isInside(place, outline) && sidesOf(outline).every((side) => distanceToSide(place, side) >= CLEARANCE) && furniture.every((one) => distanceToSolid(place, one) >= CLEARANCE);
}

function findRoute(start: Point, target: Point, past: Point, door: MovingDoor | undefined): readonly Point[] {
  if (!door) return [target, past];
  const leaf = buildLeaf(door.swing, 1);
  const way = minus(target, start);
  const isBehindLeaf = Array.from({ length: 200 }, (_, step) => add(start, way, step / 200)).some((point) => distanceToSolid(point, leaf) < ARRIVED / 4);
  const { hinge, into, closed, width } = door.swing;
  const free = add(hinge, into, width + AROUND_LEAF);
  return isBehindLeaf ? [free, add(free, closed, AROUND_LEAF), target, past] : [target, past];
}

function planAttempts({ id, width, from: room, to, near, far }: Gap, furniture: readonly Obstacle[], door: MovingDoor | undefined): readonly Attempt[] {
  const middleOf = (ends: readonly [Point, Point]): Point => [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
  const wide = unit(minus(near[1], near[0]));
  const aim = width / 2 - 0.2;
  const half = size(minus(far[0], near[0])) / 2;
  const middle = middleOf([middleOf(near), middleOf(far)]);
  const outward = unit(minus(far[0], near[0]));
  return [
    { from: room, forward: outward },
    { from: to, forward: [-outward[0], -outward[1]] as Point },
  ].flatMap(({ from, forward }) =>
    SLANTS.flatMap((slant) =>
      SPEEDS.flatMap((speed) =>
        [-aim, aim].map((aside): Attempt => {
          const direction = unit(add(forward, wide, slant));
          const target = add(middle, wide, aside);
          let distance = FARTHEST_START;
          while (distance > NEAREST_START && !hasSpace(add(target, direction, -distance), from, furniture)) distance -= 0.05;
          const slanted = hasSpace(add(target, direction, -distance), from, furniture);
          const start = slanted ? add(target, direction, -distance) : add(middle, forward, -half - WELL_PAST - BODY.radius);
          return {
            name: `${id} from ${from.id}, slant ${slant}, ${speed} m/s, ${aside < 0 ? 'left' : 'right'}`,
            start,
            route: findRoute(start, target, add(target, forward, FARTHEST_START), door),
            stride: speed * STEP_SECONDS,
            past: (place) => minus(place, middle)[0] * forward[0] + minus(place, middle)[1] * forward[1] > half + WELL_PAST,
          };
        }),
      ),
    ),
  );
}

function attempt({ body, doors }: World, door: MovingDoor | undefined, solids: readonly Obstacle[], { start, route, stride, past }: Attempt): { readonly snagged: boolean; readonly deepest: number } {
  if (solids.some((solid) => distanceToSolid(start, solid) < BODY.radius)) return { snagged: true, deepest: 0 };
  body.placeAt(...start);
  door?.use();
  let slowSteps = 0;
  let deepest = 0;
  let stop = 0;
  for (let step = 0; step < Math.ceil((6 * FARTHEST_START) / stride) + LONGEST_WAIT_STEPS; step += 1) {
    const [beforeX, , beforeZ] = body.feet;
    if (stop < route.length - 1 && size(minus(route[stop]!, [beforeX, beforeZ])) < ARRIVED + stride) stop += 1;
    const way = unit(minus(route[stop]!, [beforeX, beforeZ]));
    body.step(way[0] * stride, way[1] * stride);
    const [x, , z] = body.feet;
    for (const solid of solids) deepest = Math.max(deepest, BODY.radius - distanceToSolid([x, z], solid));
    for (const { swing, turn } of doors) deepest = Math.max(deepest, BODY.radius - distanceToSolid([x, z], buildLeaf(swing, turn)));
    if (past([x, z])) return { snagged: false, deepest };
    slowSteps = !door?.isMoving && size([x - beforeX, z - beforeZ]) < stride * SNAG_SHARE ? slowSteps + 1 : 0;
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

function walkThrough(world: World, gap: Gap, inTheWay: readonly Obstacle[], furniture: readonly Obstacle[]): WalkReport {
  const door = world.doors.find(({ swing }) => swing.id === gap.id);
  const attempts = planAttempts(gap, furniture, door);
  const fingerprint = createFingerprint();
  const results = attempts.map((one) => {
    const result = attempt(world, door, inTheWay, one);
    world.body.feet.forEach(fingerprint.add);
    world.doors.forEach(({ turn }) => fingerprint.add(turn));
    return { ...result, name: one.name };
  });
  return { walks: attempts.length, snags: results.filter(({ snagged }) => snagged).map(({ name }) => name), deepestContact: Math.max(...results.map(({ deepest }) => deepest)), fingerprint: fingerprint.read() };
}

export async function walkBetweenFurniture(home: Home, furniture: readonly Obstacle[], gap: Gap): Promise<WalkReport> {
  const solids = buildSolids(home, findHoles(home));
  const world = await createWorld([...solids, ...furniture]);
  return walkThrough(world, gap, [...solids.filter(reachesBody), ...furniture], furniture);
}

export async function walkThroughOpenings(home: Home, furniture: readonly Obstacle[] = []): Promise<Readonly<Record<string, WalkReport>>> {
  const holes = findHoles(home);
  const solids = buildSolids(home, holes);
  const swings = home.openings.filter((opening) => opening.kind === 'door').map((door) => findSwing(door, home.rooms));
  const world = await createWorld([...solids, ...furniture], swings);
  const inTheWay = [...solids.filter(reachesBody), ...furniture];
  const reports = holes.flatMap(({ opening: { id, kind, width }, room, near, far, beyond }) => {
    if (kind === 'window' || !beyond) return [];
    return [[id, walkThrough(world, { id, width, from: room, to: beyond.room, near, far }, inTheWay, furniture)] as const];
  });
  return Object.fromEntries(reports);
}
