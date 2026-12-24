import { findSwing, LEAF_THICKNESS, type Swing } from '../scene-contract/doors.ts';
import type { Home, Item, Point, Problem, Room } from '../scene-contract/home.ts';
import { findSimilar, quoteAll } from '../scene-contract/names.ts';
import { distanceToSide, dot, isInside, minus, sidesOf } from '../scene-contract/plan.ts';
import type { Columns, Span } from './columns.ts';
import { cellCentre, spansAt, type PlacedItem } from './items.ts';
import { LEAST_CLEAR, LEAST_DEEP } from './shelf.ts';
import { lengthOf } from '../scene-contract/length.ts';

export const FINE_CELL = 0.005;



const SLACK = 0.01;
const TOUCHING = 0.005;
const FLOOR_COVERING = 0.04;
const LEAST_SUPPORT = 0.5;
const PUSH = 0.02;
const FARTHEST_PUSH = 1.5;

const roundUp = (metres: number): number => Math.ceil(metres * 100 - 1e-6) / 100;
const show = ([x, z]: Point): string => `[${Number(x.toFixed(2))}, ${Number(z.toFixed(2))}]`;
const inCentimetres = (metres: number): string => `${Math.max(Math.round(metres * 100), 1)} cm`;

const outlineOf = ({ item: { at }, columns: { outline }, way }: PlacedItem): readonly Point[] =>
  outline.map(([x, z]) => [at[0] + way[0] * x - way[1] * z, at[1] + way[1] * x + way[0] * z]);

const moveTo = (placed: PlacedItem, at: Point): PlacedItem => ({ ...placed, item: { ...placed.item, at } });
const isFloorCovering = ({ item, columns: { top } }: PlacedItem): boolean => item.on === undefined && item.height === undefined && top <= FLOOR_COVERING;

function pushInside(placed: PlacedItem, { outline }: Room): { readonly deepest: number; readonly side: number; readonly at: Point } {
  const corners = outlineOf(placed);
  const sides = sidesOf(outline);
  const awayOf = (corner: Point): number => (isInside(corner, outline) ? 0 : Math.min(...sides.map((side) => distanceToSide(corner, side))));
  const aways = corners.map(awayOf);
  let [deepest, worst] = [0, 0];
  let [x, z] = placed.item.at;
  for (const [index, side] of sides.entries()) {
    const faces = corners.map((corner) => dot(minus(corner, side.from), side.outward));
    const depth = Math.max(...faces);
    const reaches = corners.some((corner, place) => faces[place]! > 0 && aways[place]! > SLACK && distanceToSide(corner, side) < Math.min(faces[place]!, aways[place]!) + SLACK);
    if (depth <= SLACK || !reaches) continue;
    if (depth > deepest) [deepest, worst] = [depth, index];
    [x, z] = [x - side.outward[0] * roundUp(depth), z - side.outward[1] * roundUp(depth)];
  }
  return { deepest, side: worst, at: [x, z] };
}

function checkWalls(placed: PlacedItem, room: Room): readonly Problem[] {
  const { item, low, columns } = placed;
  const { deepest, side, at } = pushInside(placed, room);
  const high = low + columns.top;
  return [
    ...(deepest > 0 ? [{ item: item.id, problem: `It goes ${inCentimetres(deepest)} into side ${side} of "${room.id}".`, fix: `Set "at" to ${show(at)}.` }] : []),
    ...(high > room.height + SLACK ? [{ item: item.id, problem: `Its top is at ${high.toFixed(2)} m, but "${room.id}" is ${room.height} m high.`, fix: item.height === undefined ? 'Use a lower model.' : `Set "height" to at most ${Math.floor((room.height - columns.top) * 100) / 100}.` }] : []),
  ];
}

function isHeldBy(placed: PlacedItem, other: PlacedItem): boolean {
  if (other === placed) return false;
  const { item: { at }, low, columns } = placed;
  const { item: { make }, way: [cos, sin] } = other;
  const isUnder = Math.abs(low + columns.top - other.low) <= TOUCHING && spansAt(other, at).some(([from]) => from <= TOUCHING);
  if (isUnder || make?.kind !== 'board') return isUnder;
  const [x, z] = minus(at, other.item.at);
  const place: Point = [cos * x + sin * z, cos * z - sin * x];
  const reachesThrough = low < other.low + other.columns.top && low + columns.top > other.low;
  return reachesThrough && (make.holes ?? []).some((hole) => Math.abs(place[0] - hole.at[0]) < hole.width / 2 && Math.abs(place[1] - hole.at[1]) < hole.depth / 2);
}

function checkHanging(placed: PlacedItem, room: Room, all: readonly PlacedItem[]): readonly Problem[] {
  const { item, low, columns } = placed;
  if (Math.abs(low) <= TOUCHING || Math.abs(low + columns.top - room.height) <= TOUCHING || all.some((other) => isHeldBy(placed, other))) return [];
  const corners = outlineOf(placed);
  const gaps = sidesOf(room.outline).map((side) => ({ side, gap: Math.min(...corners.map((corner) => distanceToSide(corner, side))) }));
  const nearest = gaps.toSorted((a, b) => a.gap - b.gap)[0]!;
  if (nearest.gap <= TOUCHING) return [];
  const { outward } = nearest.side;
  const at: Point = [item.at[0] + outward[0] * nearest.gap, item.at[1] + outward[1] * nearest.gap];
  return [{ item: item.id, problem: `It hangs in the air, ${inCentimetres(nearest.gap)} from the nearest wall.`, fix: `Set "at" to [${at.map((part) => Number(part.toFixed(3))).join(', ')}] to hang it on side ${gaps.indexOf(nearest)} of "${room.id}", add "on" to stand it on something, or remove "height" to stand it on the floor.` }];
}

function checkSupport(placed: PlacedItem, onto: PlacedItem): readonly Problem[] {
  const { item, supported } = placed;
  if (supported >= LEAST_SUPPORT) return [];
  if (item.make?.kind === 'books') return [{ item: item.id, problem: `"${onto.item.id}" has no free board for books there.`, fix: `Books need ${LEAST_CLEAR * 100} cm of height and ${LEAST_DEEP * 100} cm of depth. Use the "at" and "turn" of "${onto.item.id}": ${show(onto.item.at)} and ${onto.item.turn}${item.height === undefined ? '' : ', or change "height"'}.` }];
  if (supported > 0) return [{ item: item.id, problem: `${Math.round((1 - supported) * 100)}% of its base hangs over the edge of "${onto.item.id}".`, fix: `Move "at" closer to the middle of "${onto.item.id}", which is at ${show(onto.item.at)}.` }];
  const tops = spansAt(onto, item.at).map(([, high]) => Number((high + onto.low).toFixed(2)));
  if (item.height !== undefined && tops.length > 0) return [{ item: item.id, problem: `"${onto.item.id}" has nothing to stand on at or below ${item.height} m there.`, fix: `Set "height" to one of its surfaces: ${tops.join(', ')}.` }];
  return [{ item: item.id, problem: `It is not above "${onto.item.id}", so it cannot stand on it.`, fix: `Set "at" to a place on "${onto.item.id}", such as ${show(onto.item.at)}.` }];
}

const meets = (own: readonly Span[], low: number, other: readonly Span[], otherLow: number): boolean =>
  own.some(([from, to]) => other.some(([otherFrom, otherTo]) => Math.min(to + low - otherFrom - otherLow, otherTo + otherLow - from - low) > SLACK));

const reachOf = ({ columns: { outline } }: PlacedItem): number => Math.max(...outline.map((corner) => lengthOf(...corner)));

export function overlap(a: PlacedItem, b: PlacedItem): boolean {
  if (lengthOf(...minus(a.item.at, b.item.at)) > reachOf(a) + reachOf(b)) return false;
  if (Math.min(a.low + a.columns.top - b.low, b.low + b.columns.top - a.low) <= SLACK) return false;
  const { wide, deep, spans } = a.columns;
  const widths = new Uint8Array(wide);
  const runs = new Uint8Array(wide);
  for (let row = 0; row < deep; row += 1) {
    let run = 0;
    for (let column = 0; column < wide; column += 1) {
      const own = spans[row * wide + column]!;
      run = own.length > 0 && meets(own, a.low, spansAt(b, cellCentre(a, column, row)), b.low) ? run + 1 : 0;
      widths[column] = run;
    }
    for (let column = 0; column < wide; column += 1) {
      runs[column] = widths[column]! >= 3 ? runs[column]! + 1 : 0;
      if (runs[column]! >= 3) return true;
    }
  }
  return false;
}

function findFreePlace(placed: PlacedItem, others: readonly PlacedItem[], room: Room): Point | null {
  const [x, z] = placed.item.at;
  for (let distance = PUSH; distance <= FARTHEST_PUSH; distance += PUSH) {
    for (const [wayX, wayZ] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const at: Point = [Number((x + wayX * distance).toFixed(2)), Number((z + wayZ * distance).toFixed(2))];
      const moved = moveTo(placed, at);
      if (pushInside(moved, room).deepest === 0 && !others.some((other) => overlap(moved, other))) return at;
    }
  }
  return null;
}

const liesOn = ({ item: { make, on } }: PlacedItem, { item: { id } }: PlacedItem): boolean => make?.kind === 'throw' && on === id;

const areaOf = ({ columns: { wide, deep } }: PlacedItem): number => wide * deep;

function checkOverlaps(all: readonly PlacedItem[], rooms: ReadonlyMap<string, Room>): readonly Problem[] {
  const solid = all.filter((placed) => !isFloorCovering(placed));
  return solid.flatMap((one, index) =>
    solid.slice(0, index).flatMap((other): readonly Problem[] => {
      if (liesOn(one, other) || liesOn(other, one)) return [];
      if (!overlap(...((areaOf(one) <= areaOf(other) ? [one, other] : [other, one]) as [PlacedItem, PlacedItem]))) return [];
      const [small, large] = areaOf(one) <= areaOf(other) ? [one, other] : [other, one];
      const at = findFreePlace(small, solid.filter((placed) => placed !== small), rooms.get(small.item.room)!);
      return [{ item: small.item.id, problem: `It overlaps "${large.item.id}".`, fix: at ? `Set "at" to ${show(at)}, or move "${large.item.id}".` : `There is no free place near it. Move "${large.item.id}", or remove one of them.` }];
    }),
  );
}

function isInPath(placed: PlacedItem, { hinge, closed, into, width, height }: Swing): boolean {
  if (placed.low >= height) return false;
  const { wide, spans } = placed.columns;
  return spans.some((own, index) => {
    if (!own.some(([low, high]) => high + placed.low > SLACK && low + placed.low < height)) return false;
    const from = minus(cellCentre(placed, index % wide, Math.floor(index / wide)), hinge);
    const [across, deep] = [dot(from, closed), dot(from, into)];
    return across > -LEAF_THICKNESS && deep > 0 && lengthOf(across, deep) < width;
  });
}

function checkDoors(all: readonly PlacedItem[], home: Home): readonly Problem[] {
  const swings = home.openings.filter((opening) => opening.kind === 'door').map((door) => findSwing(door, home.rooms)).filter(({ opens }) => opens);
  return swings.flatMap((swing) =>
    all.filter((placed) => !isFloorCovering(placed) && isInPath(placed, swing)).map(({ item }): Problem => ({ item: item.id, problem: `It is in the path of the door "${swing.id}".`, fix: `Keep ${swing.width} m free around the hinge at ${show(swing.hinge)}, or let the door swing the other way.` })),
  );
}

function checkBase(item: Item, items: readonly Item[]): readonly Problem[] {
  if (item.on === undefined) return [];
  const names = items.filter(({ id }) => id !== item.id).map(({ id }) => id);
  if (!names.includes(item.on)) {
    const similar = findSimilar(item.on, names);
    return [{ item: item.id, problem: `It stands on "${item.on}", but there is no such item.`, fix: similar ? `Did you mean "${similar}"?` : names.length > 0 ? `Use one of: ${quoteAll(names)}.` : 'Remove "on" to stand it on the floor.' }];
  }
  const passed = new Set([item.id]);
  for (let below: string | undefined = item.on; below !== undefined; below = items.find(({ id }) => id === below)?.on) {
    if (passed.has(below)) return [{ item: item.id, problem: `It stands on "${item.on}", which does not stand on anything itself.`, fix: 'Give one of them a place on the floor, by removing its "on".' }];
    passed.add(below);
  }
  return [];
}

export function findFitProblems(home: Home, all: readonly PlacedItem[], fineOf: (placed: PlacedItem) => Columns): readonly Problem[] {
  const rooms = new Map(home.rooms.map((room) => [room.id, room]));
  const byId = new Map(all.map((placed) => [placed.item.id, placed]));
  const fine = all.map((placed) => ({ ...placed, columns: fineOf(placed) }));
  return [
    ...home.items.flatMap((item) => checkBase(item, home.items)),
    ...all.flatMap((placed): readonly Problem[] => {
      const { on, height, room } = placed.item;
      if (on !== undefined) return checkSupport(placed, byId.get(on)!);
      return height === undefined ? [] : checkHanging(placed, rooms.get(room)!, all);
    }),
    ...fine.flatMap((placed) => checkWalls(placed, rooms.get(placed.item.room)!)),
    ...checkOverlaps(fine, rooms),
    ...checkDoors(fine, home),
  ];
}
