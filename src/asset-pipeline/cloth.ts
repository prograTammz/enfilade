import type { Span } from '../home-builder/columns.ts';
import type { Noise } from '../home-builder/seeded.ts';

export interface Cloth {
  readonly columns: number;
  readonly rows: number;
  readonly positions: Float64Array;
}

export type SpansAt = (x: number, z: number) => readonly Span[];

const STEPS = 170;
const PASSES = 5;
const FALL = 0.0016;
const DRAG = 0.965;
const GRIP = 0.55;
const FLOOR = 0.012;
const FARTHEST_ESCAPE = 0.2;
const ESCAPE_STEP = 0.004;
const LAST_PASSES = 6;
const SMOOTHING = 12;
const SOFTNESS = 0.5;
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]] as const;

const findBlock = (spans: readonly Span[], y: number, gap: number): Span | undefined => spans.find(([low, high]) => y > low - gap && y < high + gap);

function escape(positions: Float64Array, at: number, gap: number, spansAt: SpansAt): boolean {
  const [x, y, z] = [positions[at]!, positions[at + 1]!, positions[at + 2]!];
  const block = findBlock(spansAt(x, z), y, gap);
  if (!block) return false;
  const up = block[1] + gap - y;
  for (let distance = ESCAPE_STEP; distance < Math.min(up, FARTHEST_ESCAPE); distance += ESCAPE_STEP) {
    for (const [wayX, wayZ] of WAYS) {
      if (findBlock(spansAt(x + wayX * distance, z + wayZ * distance), y, gap)) continue;
      positions[at] = x + wayX * distance;
      positions[at + 2] = z + wayZ * distance;
      return true;
    }
  }
  positions[at + 1] = block[1] + gap;
  return true;
}

export function dropCloth(width: number, depth: number, spacing: number, gap: number, startAt: number, spansAt: SpansAt, noise: Noise): Cloth {
  const [columns, rows] = [Math.round(width / spacing) + 1, Math.round(depth / spacing) + 1];
  const count = columns * rows;
  const positions = new Float64Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const [column, row] = [index % columns, Math.floor(index / columns)];
    positions[index * 3] = (column - (columns - 1) / 2) * spacing + noise(column * 0.21, row * 0.21) * spacing * 0.6;
    positions[index * 3 + 1] = startAt + noise(column * 0.13 + 50, row * 0.13) * 0.02;
    positions[index * 3 + 2] = (row - (rows - 1) / 2) * spacing + noise(column * 0.21, row * 0.21 + 50) * spacing * 0.6;
  }
  const threads: (readonly [number, number, number, number])[] = [];
  const tie = (column: number, row: number, right: number, down: number, stiffness: number): void => {
    const [toColumn, toRow] = [column + right, row + down];
    if (toColumn < 0 || toColumn >= columns || toRow >= rows) return;
    threads.push([(row * columns + column) * 3, (toRow * columns + toColumn) * 3, spacing * Math.sqrt(right * right + down * down), stiffness]);
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      for (const [right, down, stiffness] of [[1, 0, 0.5], [0, 1, 0.5], [1, 1, 0.25], [-1, 1, 0.25], [2, 0, 0.3], [0, 2, 0.3], [4, 0, 0.06], [0, 4, 0.06]] as const) tie(column, row, right, down, stiffness);
    }
  }
  const before = positions.slice();
  for (let step = 0; step < STEPS; step += 1) {
    for (let at = 0; at < positions.length; at += 1) {
      const now = positions[at]!;
      positions[at] = now + (now - before[at]!) * DRAG - (at % 3 === 1 ? FALL : 0);
      before[at] = now;
    }
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const [a, b, length, stiffness] of threads) {
        const [x, y, z] = [positions[b]! - positions[a]!, positions[b + 1]! - positions[a + 1]!, positions[b + 2]! - positions[a + 2]!];
        const distance = Math.sqrt(x * x + y * y + z * z) || 1;
        const pull = ((distance - length) / distance) * stiffness;
        positions[a]! += x * pull;
        positions[a + 1]! += y * pull;
        positions[a + 2]! += z * pull;
        positions[b]! -= x * pull;
        positions[b + 1]! -= y * pull;
        positions[b + 2]! -= z * pull;
      }
    }
    for (let at = 0; at < positions.length; at += 3) {
      const isDown = positions[at + 1]! < FLOOR;
      if (isDown) positions[at + 1] = FLOOR;
      if (!escape(positions, at, gap, spansAt) && !isDown) continue;
      for (const axis of [0, 2]) positions[at + axis]! += (before[at + axis]! - positions[at + axis]!) * GRIP * (Math.abs(before[at + axis]! - positions[at + axis]!) < 0.01 ? 1 : 0);
      before[at + 1] = positions[at + 1]!;
    }
  }
  for (let pass = 0; pass < SMOOTHING; pass += 1) {
    const rough = positions.slice();
    for (let index = 0; index < count; index += 1) {
      const [column, row] = [index % columns, Math.floor(index / columns)];
      const [isInRow, isInColumn] = [column > 0 && column < columns - 1, row > 0 && row < rows - 1];
      const around = [...(isInRow ? [index - 1, index + 1] : []), ...(isInColumn && (isInRow || column === 0 || column === columns - 1) ? [index - columns, index + columns] : [])];
      if (around.length === 0) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        const mean = around.reduce((sum, other) => sum + rough[other * 3 + axis]!, 0) / around.length;
        positions[index * 3 + axis] = rough[index * 3 + axis]! + (mean - rough[index * 3 + axis]!) * SOFTNESS;
      }
    }
    for (let at = 0; at < positions.length; at += 3) escape(positions, at, gap, spansAt);
  }
  const middle = new Float64Array(3);
  for (let pass = 0; pass < LAST_PASSES; pass += 1) {
    for (const [a, b, length] of threads) {
      if (length > spacing * 1.5) continue;
      const [x, y, z] = [0, 1, 2].map((axis) => (positions[a + axis]! + positions[b + axis]!) / 2) as [number, number, number];
      middle.set([x, y, z]);
      if (!escape(middle, 0, gap / 2, spansAt)) continue;
      const moved = [middle[0]! - x, middle[1]! - y, middle[2]! - z];
      for (const end of [a, b]) for (const axis of [0, 1, 2]) positions[end + axis]! += moved[axis]!;
    }
    for (let at = 0; at < positions.length; at += 3) escape(positions, at, gap, spansAt);
  }
  return { columns, rows, positions };
}
