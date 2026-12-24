import { OUTER_WALL, OWN_MATERIALS, THICKEST_WALL, THINNEST_WALL, type Home, type Item, type Opening, type Problem, type Room } from './home.ts';
import { findDoorClashes } from './door-clashes.ts';
import { findLampProblems, findTimeProblems } from './lamps.ts';
import { findSimilar, quoteAll } from './names.ts';
import { along, crossesItself, distanceBetween, distanceToSide, findFacing, isInside, overlaps, sidesOf, signedArea, type Facing } from './plan.ts';

const SLACK = 0.01;
const SHORTEST_SIDE = 0.1;
const SMALLEST_AREA = 0.5;
const MADE_OF = ['material', 'rail', 'paper', 'cabinet', 'metal', 'frame', 'shade', 'panel', 'inside', 'handle', 'plinth'];

const roundDown = (metres: number): number => Math.floor(metres * 100 + 1e-6) / 100;
const roundUp = (metres: number): number => Math.ceil(metres * 100 - 1e-6) / 100;
const round = (metres: number): number => Math.round(metres * 100) / 100;

function checkIds({ rooms, openings, items, lamps }: Home): readonly Problem[] {
  const counts = new Map<string, number>();
  for (const { id } of [...rooms, ...openings, ...items, ...lamps]) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count > 1)
    .map(([id, count]) => ({ item: id, problem: `The id "${id}" is used ${count} times.`, fix: 'Give every room, opening, item and lamp a different "id".' }));
}

function checkOutline({ id, outline }: Room): readonly Problem[] {
  const short = sidesOf(outline).findIndex((side) => side.length < SHORTEST_SIDE);
  if (short >= 0) return [{ item: id, problem: `Side ${short} of "${id}" is shorter than ${SHORTEST_SIDE} m.`, fix: 'Remove one of its two corners. The last corner joins the first by itself, so do not repeat it.' }];
  if (crossesItself(outline)) return [{ item: id, problem: `The outline of "${id}" crosses itself.`, fix: 'List the corners in order, walking once around the room.' }];
  const area = Math.abs(signedArea(outline));
  if (area < SMALLEST_AREA) return [{ item: id, problem: `"${id}" covers only ${round(area)} square metres.`, fix: `Make it at least ${SMALLEST_AREA} square metres. Corners are in metres.` }];
  return [];
}

function checkSpacing(rooms: readonly Room[]): readonly Problem[] {
  return rooms.flatMap((room, index) =>
    rooms.slice(0, index).flatMap((earlier) => {
      if (overlaps(room.outline, earlier.outline)) {
        return [{ item: room.id, problem: `"${room.id}" overlaps "${earlier.id}".`, fix: `Move one of them, and leave space for the wall between them: at least ${THINNEST_WALL} m.` }];
      }
      const gap = distanceBetween(room.outline, earlier.outline);
      if (gap >= THINNEST_WALL - 1e-6) return [];
      return [{ item: room.id, problem: `There is no space for a wall between "${room.id}" and "${earlier.id}": they are ${round(gap)} m apart.`, fix: `Outlines follow the inside of each room. Leave at least ${THINNEST_WALL} m between them. Inner walls are usually 0.12 m.` }];
    }),
  );
}

function describeUnknownRoom(item: string, name: string, rooms: readonly Room[]): Problem {
  const names = rooms.map((room) => room.id);
  const similar = findSimilar(name, names);
  return { item, problem: `There is no room called "${name}".`, fix: similar ? `Did you mean "${similar}"?` : `Use one of: ${quoteAll(names)}.` };
}

function checkMaterials({ rooms, openings, materials, items }: Home, brokenIds: ReadonlySet<string>): readonly Problem[] {
  const own = materials.map(({ id }) => id);
  const known = [...new Set([...own, ...OWN_MATERIALS.map(({ id }) => id)])];
  const repeated = [...new Set(own.filter((id, index) => own.indexOf(id) !== index))].map((id): Problem => ({ item: id, problem: `The material "${id}" is described more than once.`, fix: 'Keep one of them.' }));
  const used = [...rooms.map(({ id, floor, walls, ceiling, skirting, fittings }) => ({ id, parts: { floor, walls, ceiling, skirting: skirting?.material, fittings: fittings?.material } })), ...openings.map((opening) => ({ id: opening.id, parts: { frame: opening.kind === 'window' ? opening.frame?.material : undefined, casing: opening.kind === 'window' ? undefined : opening.casing?.material } })), ...items.map(({ id, make }) => ({ id, parts: Object.fromEntries(MADE_OF.map((part) => [part, (make as Readonly<Partial<Record<string, string>>> | undefined)?.[part]])) }))];
  const unknown = used.flatMap(({ id, parts }) =>
    Object.entries(parts).flatMap(([part, name]): readonly Problem[] => {
      if (name === undefined || known.includes(name) || brokenIds.has(name)) return [];
      const similar = findSimilar(name, known);
      const add = `add it to "materials": { "id": "${name}", "colour": "#b08a5e", "roughness": 0.6 }`;
      return [{ item: id, problem: `The ${part} of "${id}" uses "${name}", which is not in "materials".`, fix: similar ? `Did you mean "${similar}"? If not, ${add}.` : `${add[0]!.toUpperCase()}${add.slice(1)}.` }];
    }),
  );
  return [...repeated, ...unknown];
}

function checkTop(opening: Opening, room: Room): readonly Problem[] {
  const sill = opening.kind === 'window' ? opening.sill : 0;
  const top = sill + opening.height;
  if (top <= room.height + SLACK) return [];
  const fix = sill < room.height ? `Set "height" to at most ${roundDown(room.height - sill)}${sill > 0 ? ', or lower "sill"' : ''}.` : `Set "sill" below ${room.height}.`;
  return [{ item: opening.id, problem: `The top is at ${round(top)} m, but "${room.id}" is ${room.height} m high.`, fix }];
}

function checkFit(opening: Opening, room: Room): readonly Problem[] {
  const { id, kind, at, width } = opening;
  const [, side] = opening.wall;
  const wall = sidesOf(room.outline)[side];
  if (!wall) return [{ item: id, problem: `"${room.id}" has no side ${side}.`, fix: `Use a side from 0 to ${room.outline.length - 1}. Side 0 runs from the first corner to the second.` }];
  const problems: Problem[] = [];
  const length = `side ${side} of "${room.id}" is ${round(wall.length)} m long`;
  if (width > wall.length + SLACK) {
    const most = at < wall.length ? roundDown(wall.length - at) : roundDown(wall.length);
    problems.push({ item: id, problem: `The ${kind} is ${width} m wide, but ${length}.`, fix: `Set "width" to at most ${most}.` });
  } else if (at + width > wall.length + SLACK) {
    problems.push({ item: id, problem: `The ${kind} ends ${round(at + width)} m along the wall, but ${length}.`, fix: `Set "at" to at most ${roundDown(wall.length - width)}, or make it narrower.` });
  }
  return [...problems, ...checkTop(opening, room)];
}

interface Placed {
  readonly opening: Opening;
  readonly room: Room;
  readonly facing: readonly Facing[];
}

const covers = ({ from, to }: Facing, { at, width }: Opening): boolean => from <= at + SLACK && to >= at + width - SLACK;
const touches = ({ from, to }: Facing, { at, width }: Opening): boolean => Math.min(to, at + width) - Math.max(from, at) > SLACK;

function checkOtherSide({ opening, room, facing }: Placed): readonly Problem[] {
  const through = facing.find((other) => covers(other, opening));
  if (through) return checkTop(opening, through.room);
  const partly = facing.find((other) => touches(other, opening));
  if (!partly) return [];
  const { id, kind, width } = opening;
  const least = roundUp(Math.max(partly.from, 0));
  const most = roundDown(Math.min(partly.to, sidesOf(room.outline)[opening.wall[1]]!.length) - width);
  const fix = most >= least ? `Set "at" between ${least} and ${most}.` : `Set "at" to ${least} and "width" to at most ${roundDown(most + width - least)}.`;
  return [{ item: id, problem: `The ${kind} opens only partly into "${partly.room.id}". The rest runs into a wall.`, fix }];
}

function checkOutside({ opening, room, facing }: Placed, rooms: readonly Room[]): readonly Problem[] {
  if (facing.some((other) => touches(other, opening))) return [];
  const own = sidesOf(room.outline)[opening.wall[1]]!;
  const outer = [0, 0.5, 1].map((part) => along(own, opening.at + opening.width * part, OUTER_WALL));
  const blocking = rooms.find((other) =>
    sidesOf(other.outline).some((side, index) => (other !== room || index !== opening.wall[1]) && outer.some((point) => distanceToSide(point, side) < OUTER_WALL - SLACK)),
  );
  if (!blocking) return [];
  return [{ item: opening.id, problem: `The ${opening.kind} is blocked by an outer wall of "${blocking.id}".`, fix: `Outer walls are ${OUTER_WALL} m thick. Move the ${opening.kind} along its wall, away from that corner.` }];
}

interface Span {
  readonly opening: Opening;
  readonly wall: string;
  readonly from: number;
  readonly to: number;
}

function spansOf({ opening, room, facing }: Placed): readonly Span[] {
  const { at, width, wall } = opening;
  const own = { opening, wall: `${room.id} ${wall[1]}`, from: at, to: at + width };
  const through = facing.filter((other) => covers(other, opening)).map((other) => ({ opening, wall: `${other.room.id} ${other.side}`, from: other.to - at - width, to: other.to - at }));
  return [own, ...through];
}

function checkClashes(placed: readonly Placed[]): readonly Problem[] {
  const spans = placed.map(spansOf);
  const heights = (opening: Opening): readonly [number, number] => (opening.kind === 'window' ? [opening.sill, opening.sill + opening.height] : [0, opening.height]);
  const clash = (a: Span, b: Span): boolean => {
    const [low, high] = heights(a.opening);
    const [otherLow, otherHigh] = heights(b.opening);
    return a.wall === b.wall && Math.min(a.to, b.to) - Math.max(a.from, b.from) > SLACK && Math.min(high, otherHigh) - Math.max(low, otherLow) > SLACK;
  };
  return placed.flatMap(({ opening }, index) => {
    const earlier = placed.findIndex((_, other) => other < index && spans[index]!.some((span) => spans[other]!.some((against) => clash(span, against))));
    if (earlier < 0) return [];
    return [{ item: opening.id, problem: `The ${opening.kind} overlaps "${placed[earlier]!.opening.id}" in the same wall.`, fix: 'Change "at" or "width" so they are apart. An opening between two rooms is listed once, in either room.' }];
  });
}

function checkReachable(rooms: readonly Room[], placed: readonly Placed[]): readonly Problem[] {
  const links = placed
    .filter(({ opening }) => opening.kind !== 'window')
    .map(({ opening, room, facing }) => [room.id, facing.find((other) => covers(other, opening))?.room.id ?? 'outside'] as const);
  const reached = new Set([links.some((link) => link[1] === 'outside') ? 'outside' : rooms[0]!.id]);
  for (let before = -1; before < reached.size; ) {
    before = reached.size;
    for (const [a, b] of links) if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
  }
  return rooms
    .filter(({ id }) => !reached.has(id))
    .map(({ id }) => ({ item: id, problem: `"${id}" cannot be reached on foot.`, fix: `Add a door or a passage to a wall it shares with another room. Shared walls are at most ${THICKEST_WALL} m thick.` }));
}

function checkPlace({ id, at, room: name }: Item, rooms: readonly Room[]): readonly Problem[] {
  const room = rooms.find((candidate) => candidate.id === name);
  if (!room) return [describeUnknownRoom(id, name, rooms)];
  if (isInside(at, room.outline)) return [];
  const actual = rooms.find((candidate) => isInside(at, candidate.outline));
  const inside = `move "at" inside "${name}"`;
  return [{ item: id, problem: `It stands at [${at.join(', ')}], outside "${name}".`, fix: actual ? `Set "room" to "${actual.id}", or ${inside}.` : `${inside[0]!.toUpperCase()}${inside.slice(1)}. Places use the same metres as the outlines.` }];
}

export function findProblems(home: Home, brokenIds: ReadonlySet<string> = new Set()): readonly Problem[] {
  const { rooms, openings, items } = home;
  const outlineProblems = rooms.flatMap(checkOutline);
  const badOutlines = new Set(outlineProblems.map(({ item }) => item));
  const roomProblems = [...outlineProblems, ...checkSpacing(rooms.filter(({ id }) => !badOutlines.has(id)))];

  const usable = rooms.filter(({ id }) => !badOutlines.has(id));
  const isKnownBroken = (name: string): boolean => brokenIds.has(name) || badOutlines.has(name);

  const openingProblems: Problem[] = [];
  const placed: Placed[] = [];
  for (const opening of openings) {
    const [name, side] = opening.wall;
    if (isKnownBroken(name)) continue;
    const room = usable.find((candidate) => candidate.id === name);
    const found = room ? checkFit(opening, room) : [describeUnknownRoom(opening.id, name, rooms)];
    openingProblems.push(...found);
    if (room && found.length === 0) placed.push({ opening, room, facing: findFacing(room, side, usable) });
  }
  if (roomProblems.length === 0) openingProblems.push(...placed.flatMap(checkOtherSide), ...placed.flatMap((one) => checkOutside(one, usable)), ...checkClashes(placed));

  if (roomProblems.length + openingProblems.length === 0) openingProblems.push(...findDoorClashes(placed.map(({ opening }) => opening).filter((opening) => opening.kind === 'door'), usable));

  const planIsSound = roomProblems.length + openingProblems.length + brokenIds.size === 0 && rooms.length > 0;
  return [
    ...checkIds(home),
    ...checkMaterials(home, brokenIds),
    ...roomProblems,
    ...openingProblems,
    ...(planIsSound ? checkReachable(rooms, placed) : []),
    ...items.filter(({ room }) => !isKnownBroken(room)).flatMap((item) => checkPlace(item, usable)),
    ...findLampProblems(home, isKnownBroken),
    ...findTimeProblems(home, isKnownBroken),
  ];
}
