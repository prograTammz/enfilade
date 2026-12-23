import { DIVIDER, DOORWAY, MAIN, type Solid, type Vec3 } from '../room/room.ts';
import { contactDepth, STEP_SECONDS, type Walker } from './world.ts';

export interface Walk {
  readonly from: 'main' | 'dark';
  /** Metres sideways for each metre forwards. 1.75 is about 60 degrees off straight. */
  readonly slant: number;
  readonly metresPerSecond: number;
  /** How far off the middle of the doorway the person aims, in metres. */
  readonly aimOff: number;
}

export interface WalkResults {
  readonly walks: number;
  readonly snags: number;
  readonly deepestContactMetres: number;
  /** Changes if any walk ends even one bit away from where it did before. */
  readonly fingerprint: string;
}

const DOOR_MIDDLE = { x: MAIN.width + DIVIDER / 2, z: (DOORWAY.fromZ + DOORWAY.toZ) / 2 };
const START_DISTANCE = 1.5;
/** The person is through once this far past the middle of the wall. */
const THROUGH = 0.4;
/** A snag is moving at under a tenth of the wanted speed for a tenth of a second, or never getting through. */
const SNAG_SHARE = 0.1;
const SNAG_STEPS = 6;

/**
 * 100 walks from both sides. The body has 15 cm to spare on each side of the doorway and every walk aims
 * 20 cm off the middle, so it has to slide round the frame the way a careless person would.
 */
export function planWalks(): Walk[] {
  const walks: Walk[] = [];
  for (const from of ['main', 'dark'] as const)
    for (const slant of [-1.75, -0.6, 0, 0.6, 1.75])
      for (const metresPerSecond of [0.5, 1, 1.4, 2.2, 3.5])
        for (const aimOff of [-0.2, 0.2]) walks.push({ from, slant, metresPerSecond, aimOff });
  return walks;
}

interface Outcome {
  readonly snagged: boolean;
  readonly deepestContactMetres: number;
  readonly end: Vec3;
}

function takeWalk(walker: Walker, solids: readonly Solid[], { from, slant, metresPerSecond, aimOff }: Walk): Outcome {
  const forwards = from === 'main' ? 1 : -1;
  // Only square roots here. Browsers may round sines and cosines differently, which would change the input.
  const length = Math.sqrt(1 + slant * slant);
  const directionX = forwards / length;
  const directionZ = slant / length;
  walker.placeAt(DOOR_MIDDLE.x - directionX * START_DISTANCE, DOOR_MIDDLE.z + aimOff - directionZ * START_DISTANCE);

  const stride = metresPerSecond * STEP_SECONDS;
  const maxSteps = Math.ceil((4 * START_DISTANCE) / stride);
  let slowSteps = 0;
  let snagged = false;
  let through = false;
  let deepestContactMetres = 0;
  for (let i = 0; i < maxSteps && !through && !snagged; i += 1) {
    const before = walker.feet;
    walker.step(directionX * stride, directionZ * stride);
    const after = walker.feet;
    const movedX = after[0] - before[0];
    const movedZ = after[2] - before[2];
    slowSteps = Math.sqrt(movedX * movedX + movedZ * movedZ) < stride * SNAG_SHARE ? slowSteps + 1 : 0;
    snagged ||= slowSteps >= SNAG_STEPS;
    for (const solid of solids) deepestContactMetres = Math.max(deepestContactMetres, contactDepth(after, solid));
    through = (after[0] - DOOR_MIDDLE.x) * forwards > THROUGH;
  }
  return { snagged: snagged || !through, deepestContactMetres, end: walker.feet };
}

/** FNV-1a over the exact bytes of every number. */
function fingerprint(numbers: readonly number[]): string {
  let hash = 0x811c9dc5;
  for (const byte of new Uint8Array(new Float64Array(numbers).buffer)) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function takeAllWalks(walker: Walker, solids: readonly Solid[]): WalkResults {
  const outcomes = planWalks().map((walk) => takeWalk(walker, solids, walk));
  return {
    walks: outcomes.length,
    snags: outcomes.filter((outcome) => outcome.snagged).length,
    deepestContactMetres: Math.max(...outcomes.map((outcome) => outcome.deepestContactMetres)),
    fingerprint: fingerprint(outcomes.flatMap((outcome) => outcome.end)),
  };
}
