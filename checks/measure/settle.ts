import { comparePixel, type Image } from './images.ts';

export interface Sample {
  /** Time since the move. */
  readonly atMs: number;
  readonly picture: Image;
}

export interface Settling {
  /** Null when the picture was still changing at the end of the recording. */
  readonly settledMs: number | null;
  /** Share of the picture that the move changed, 0 to 1. */
  readonly changedShare: number;
}

const TOLERANCE = 0.02;

/** Finds when a picture gets close to its own final state, and stays there, looking only at pixels the move changed. */
export function measureSettling(before: Image, samples: readonly Sample[]): Settling {
  const final = samples.at(-1)!.picture;
  const changed: number[] = [];
  for (let i = 0; i < final.data.length; i += 4) {
    if (comparePixel(before, final, i).differs) changed.push(i);
  }
  if (changed.length === 0) throw new Error('The move changed nothing in the picture');

  const isClose = ({ picture }: Sample): boolean => {
    const total = changed.reduce((sum, i) => sum + comparePixel(picture, final, i).brightness, 0);
    return total / changed.length / 255 <= TOLERANCE;
  };
  const settledIndex = samples.findLastIndex((sample) => !isClose(sample)) + 1;
  // The last picture always matches itself, so settling there proves nothing.
  const settledMs = settledIndex < samples.length - 1 ? samples[settledIndex]!.atMs : null;
  return { settledMs, changedShare: changed.length / (final.width * final.height) };
}
