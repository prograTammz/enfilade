import type { Joint } from '../home-builder/joints.ts';
import { createRandom } from '../home-builder/seeded.ts';
import type { Flat, Vec3 } from '../home-builder/surface.ts';
import { USUAL_FOOT, widthOf } from '../scene-contract/cabinets.ts';
import type { Cabinets, CabinetUnit } from '../scene-contract/home.ts';
import { buildFront, buildHandle, frameOf, FRONT_GAP, FRONT_THICK, HANDLE_REACH, type Front } from './fronts.ts';
import { joinParts, type MadePart } from './made-shape.ts';
import { buildPlank } from './plank.ts';

const BOARD = 0.018;
const BACK_BOARD = 0.006;
const LAP = 0.003;
const BEHIND_FRONT = 0.003;
const PLINTH_BACK = 0.048;
const COUNTER = 1.2;
const DARKNESS = { back: 0.3, front: 0.65 };
const DRAWER = { side: 0.013, inset: 0.026, floor: 0.04, back: 0.062, tall: 0.115, headroom: 0.075, pull: 0.46, share: 0.85 };
const OPEN = { door: 100, down: 88 };
const HANDLE = { below: 0.031, belowLow: 0.024, low: 0.22, end: 0.12, hung: 0.12 };

type Move = Pick<Joint, 'slide' | 'hinge'>;

interface Opening extends Front {
  readonly id: string;
}

export function makeCabinets(wanted: Cabinets, id: string): readonly MadePart[] {
  const { depth, tall, foot = USUAL_FOOT, material, inside, handle, plinth, units } = wanted;
  const random = createRandom(id);
  const place = (): Flat => [random() * 2, random() * 2];
  const [wall, face] = [-depth / 2, depth / 2];
  const end = face - FRONT_THICK - BEHIND_FRONT;
  const isHung = foot === 0;
  const start = -widthOf(wanted) / 2;
  const parts: MadePart[] = [];

  const darken = (part: MadePart): MadePart => ({
    ...part,
    isInside: true,
    colours: part.positions.flatMap((_, index) => (index % 3 === 0 ? Array.from({ length: 3 }, () => DARKNESS.back + (DARKNESS.front - DARKNESS.back) * Math.min(Math.max((part.positions[index + 2]! - wall) / (end - wall), 0), 1)) : [])),
  });
  const line = (low: Vec3, high: Vec3): void => void parts.push(darken(buildPlank(inside, low, high, 0, 1)));
  const shell = (low: Vec3, high: Vec3): void => void parts.push(buildPlank(material, low, high, 0.0008, 1, place()));

  const attach = (front: Opening, move: Move, own: readonly MadePart[]): void => {
    const joint: Joint = { id: `${id}/${front.id}`, low: [front.left + FRONT_GAP, front.low + FRONT_GAP, face - FRONT_THICK], high: [front.right - FRONT_GAP, front.high - FRONT_GAP, face + HANDLE_REACH], ...move };
    parts.push(...own.map((part) => ({ ...part, joint })));
  };
  const gripAcross = (front: Front): readonly MadePart[] => {
    const below = front.high - front.low > HANDLE.low ? HANDLE.below : HANDLE.belowLow;
    return buildHandle(handle, [(front.left + front.right) / 2, front.high - below, face], 'across', (front.right - front.left) / 2);
  };
  const gripUp = (front: Front, isLeft: boolean): readonly MadePart[] => {
    const half = frameOf(front) / 2 + FRONT_GAP;
    const height = isHung ? front.low + HANDLE.hung : front.high - HANDLE.end;
    return buildHandle(handle, [isLeft ? front.right - half : front.left + half, height, face], 'up', (front.high - front.low) * 0.6);
  };
  const buildDrawer = ({ left, right, low, high }: Front): readonly MadePart[] => {
    const [from, to, floor] = [left + DRAWER.inset, right - DRAWER.inset, low + DRAWER.floor];
    const top = floor + Math.min(DRAWER.tall, high - low - DRAWER.headroom);
    const back = wall + DRAWER.back;
    const box: readonly (readonly [Vec3, Vec3])[] = [
      [[from, floor - 0.012, back], [to, floor, end]],
      [[from - DRAWER.side, floor - 0.012, back], [from, top, end]],
      [[to, floor - 0.012, back], [to + DRAWER.side, top, end]],
      [[from, floor, back - 0.012], [to, top, back]],
    ];
    return box.map(([lowest, highest]) => darken(buildPlank(inside, lowest, highest, 0, 1)));
  };
  const pull = (): Move => ({ slide: [0, 0, Math.min(DRAWER.pull, depth * DRAWER.share)] });

  const buildUnit = (unit: CabinetUnit, index: number, left: number): void => {
    const { width, doors, hinge, drawers, opens, gap, shelves = 0, style = wanted.style } = unit;
    if (gap) return;
    const right = left + width;
    const whole: Opening = { id: `${index + 1}`, left, right, low: foot, high: tall, face };
    const panel = (front: Front): readonly MadePart[] => buildFront(style, material, front, place, wanted.panel);
    const hasLid = isHung || tall > COUNTER;
    const [innerLow, innerHigh] = [foot + BOARD, hasLid ? tall - BOARD : tall];
    line([left, foot, wall], [left + BOARD, tall, end]);
    line([right - BOARD, foot, wall], [right, tall, end]);
    line([left + BOARD, foot, wall], [right - BOARD, innerLow, end]);
    line([left + BOARD - LAP, innerLow - LAP, wall], [right - BOARD + LAP, innerHigh, wall + BACK_BOARD]);
    if (hasLid) line([left + BOARD, innerHigh, wall], [right - BOARD, tall, end]);
    for (let shelf = 1; shelf <= shelves; shelf += 1) {
      const height = innerLow + ((innerHigh - innerLow) * shelf) / (shelves + 1);
      line([left + BOARD, height - BOARD, wall + BACK_BOARD], [right - BOARD, height, end - 0.02]);
    }
    if (doors) {
      const wide = width / doors;
      for (let door = 0; door < doors; door += 1) {
        const isLeft = doors === 2 ? door === 0 : hinge === 'left';
        const front: Opening = { ...whole, id: doors === 2 ? `${index + 1}-${isLeft ? 'left' : 'right'}` : whole.id, left: left + wide * door, right: left + wide * (door + 1) };
        const at: Vec3 = [isLeft ? front.left + FRONT_GAP : front.right - FRONT_GAP, 0, face];
        attach(front, { hinge: { at, axis: 'up', degrees: isLeft ? -OPEN.door : OPEN.door } }, [...panel(front), ...gripUp(front, isLeft)]);
      }
    } else if (drawers) {
      let high = tall;
      drawers.forEach((height, drawer) => {
        const front: Opening = { ...whole, id: `${index + 1}-${drawer + 1}`, low: Math.max(high - height, foot), high };
        high -= height;
        attach(front, pull(), [...panel(front), ...gripAcross(front), ...buildDrawer(front)]);
      });
    } else if (opens === 'out') attach(whole, pull(), [...panel(whole), ...gripAcross(whole), ...buildDrawer(whole)]);
    else if (opens === 'down') attach(whole, { hinge: { at: [0, foot + FRONT_GAP, face - FRONT_THICK], axis: 'across', degrees: OPEN.down } }, [...panel(whole), ...gripAcross(whole)]);
    else parts.push(...panel(whole));
  };

  let left = start;
  units.forEach((unit, index) => {
    buildUnit(unit, index, left);
    left += unit.width;
  });
  let from = start;
  for (const [index, { width, gap }] of units.entries()) {
    const to = from + width;
    if (!gap) {
      if (index === 0 || units[index - 1]!.gap) shell([from - 0.0015, foot, wall], [from, tall, end]);
      if (index === units.length - 1 || units[index + 1]!.gap) shell([to, foot, wall], [to + 0.0015, tall, end]);
      if (isHung) shell([from, foot - 0.0015, wall], [to, foot, end]);
      if (!isHung && plinth) parts.push(buildPlank(plinth, [from, 0, wall + 0.05], [to, foot, face - PLINTH_BACK - FRONT_THICK], 0, 0));
    }
    from = to;
  }
  return joinParts(parts);
}

