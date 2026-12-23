import { LEAF_GAP, LEAF_THICKNESS, leafPoint, turnLeaf, type Swing } from '../scene-contract/doors.ts';
import type { Solid } from './solids.ts';

const SWING_SECONDS = 0.9;

export interface MovingDoor {
  readonly swing: Swing;
  readonly turn: number;
  readonly isOpening: boolean;
  readonly isMoving: boolean;
  use(): void;
  shut(): void;
  readonly nextLeaf: Solid;
  advance(): void;
}

export function buildLeaf(swing: Swing, turn: number): Solid {
  const { id, width, height } = swing;
  const [x, z] = leafPoint(swing, turn, width / 2, LEAF_THICKNESS / 2);
  return { id, centre: [x, height / 2, z], half: [width / 2 - LEAF_GAP, height / 2 - LEAF_GAP, LEAF_THICKNESS / 2], along: turnLeaf(swing, turn).along };
}

export function createDoor(swing: Swing, stepSeconds: number): MovingDoor {
  let progress = 0;
  let isOpening = false;
  const step = stepSeconds / SWING_SECONDS;
  const next = (): number => (isOpening ? Math.min(progress + step, 1) : Math.max(progress - step, 0));
  const ease = (share: number): number => share * share * (3 - 2 * share);

  return {
    swing,
    get turn() {
      return ease(progress);
    },
    get isOpening() {
      return isOpening;
    },
    get isMoving() {
      return progress !== (isOpening ? 1 : 0);
    },
    use() {
      if (swing.opens) isOpening = !isOpening;
    },
    shut() {
      progress = 0;
      isOpening = false;
    },
    get nextLeaf() {
      return buildLeaf(swing, ease(next()));
    },
    advance() {
      progress = next();
    },
  };
}
