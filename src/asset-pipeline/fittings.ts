import { PLATE, placeFittings, type Fitting } from '../home-builder/fittings.ts';
import type { PlacedItem } from '../home-builder/items.ts';
import type { Frame } from '../home-builder/surface.ts';
import type { Home } from '../scene-contract/home.ts';
import { sidesOf } from '../scene-contract/plan.ts';
import { fittingsOf } from '../scene-contract/trim.ts';
import { wayOf } from '../scene-contract/turn.ts';
import { joinParts, type MadePart } from './made-shape.ts';
import { buildLoft, buildRoundBox, roundOutline, type Ring } from './rounded.ts';
import { standIn } from './sweep.ts';

const [THICK, EDGE, STEPS] = [0.009, 0.002, 6];
const ROCKER = { wide: 0.055, proud: 0.0022, from: 0.004, edge: 0.0015 };
const CUP = { radius: 0.0215, floor: 0.0006, lip: 0.001 };
const PIN = { radius: 0.0026, apart: 0.019, proud: 0.0003 };
const INK = 0.02;

const AROUND = (STEPS + 1) * 4;
const circle = (radius: number, depth: number, across = 0): Ring => Array.from({ length: AROUND }, (_, index) => {
  const [cos, sin] = wayOf(((index + 0.5) * 360) / AROUND);
  return [across + radius * cos, radius * sin, depth];
});

const square = (inset: number, depth: number): Ring => {
  const [wide, corner] = [PLATE - inset * 2, 0.006 - inset];
  return roundOutline({ width: wide, depth: wide, front: [corner, corner], back: [corner, corner] }, STEPS).map(([x, y]) => [x, y, depth]);
};

const plate: readonly Ring[] = [square(0, 0), square(0, THICK - EDGE), square(EDGE * 0.3, THICK - EDGE * 0.3), square(EDGE, THICK)];

function buildSwitch(material: string): readonly MadePart[] {
  const half = ROCKER.wide / 2;
  return [
    buildLoft(material, [...plate, plate.at(-1)!.map(([, , depth]) => [0, 0, depth])]),
    buildRoundBox(material, [-half, -half, ROCKER.from], [half, half, THICK + ROCKER.proud], ROCKER.edge),
  ];
}

function buildSocket(material: string): readonly MadePart[] {
  const cup = [circle(CUP.radius + CUP.lip, THICK), circle(CUP.radius, THICK - CUP.lip), circle(CUP.radius, CUP.floor), circle(CUP.radius, CUP.floor), circle(0, CUP.floor)];
  const pins = [-1, 1].map((side): MadePart => {
    const across = (side * PIN.apart) / 2;
    const pin = buildLoft(material, [circle(PIN.radius, CUP.floor + PIN.proud, across), circle(0, CUP.floor + PIN.proud, across)]);
    return { ...pin, colours: pin.positions.map(() => INK) };
  });
  return [buildLoft(material, [...plate, ...cup]), ...pins];
}

function build({ kind, room, side: index, at, height }: Fitting): readonly MadePart[] {
  const { from, along, outward } = sidesOf(room.outline)[index]!;
  const frame: Frame = { origin: [from[0] + along[0] * at, height, from[1] + along[1] * at], across: [along[0], 0, along[1]], up: [0, 1, 0], normal: [-outward[0], 0, -outward[1]] };
  const { material } = fittingsOf(room)!;
  return (kind === 'switch' ? buildSwitch(material) : buildSocket(material)).map((part) => standIn(part, frame));
}

export function buildFittings(home: Home, placed: readonly PlacedItem[]): readonly { readonly room: string; readonly parts: readonly MadePart[] }[] {
  return [...Map.groupBy(placeFittings(home, placed), ({ room }) => room.id)].map(([room, fittings]) => {
    const [inked, plain] = [true, false].map((isInked) => joinParts(fittings.flatMap(build).filter(({ colours }) => (colours !== undefined) === isInked)));
    return { room, parts: [...plain!, ...inked!.map((part) => ({ ...part, colours: part.positions.map(() => INK) }))] };
  });
}
