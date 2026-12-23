import type { GpuReport } from '../gpu.ts';

export interface ImagesResult {
  readonly gpu: GpuReport;
  /** The same view photographed by two separate browser runs. */
  readonly repeats: readonly { readonly view: string; readonly differentShare: number }[];
  /** Two different views compared. If these look alike, the check cannot see differences at all. */
  readonly controlDifferentShare: number;
}

const MOST_DIFFERENT_SHARE = 0.001;
const LEAST_CONTROL_SHARE = 0.1;

export function imagesPassed(result: ImagesResult): boolean {
  return (
    !result.gpu.software &&
    result.repeats.length > 0 &&
    result.repeats.every((repeat) => repeat.differentShare <= MOST_DIFFERENT_SHARE) &&
    result.controlDifferentShare >= LEAST_CONTROL_SHARE
  );
}
