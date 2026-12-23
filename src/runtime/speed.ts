export interface Speed {
  readonly pictures: number;
  readonly perSecond: number;
  readonly longestMs: number;
  readonly late: number;
  readonly workMs: number;
  readonly longestWorkMs: number;
}

const LATE = 1.5;

export function summarizeSpeed(gaps: readonly number[], work: readonly number[]): Speed {
  const sorted = gaps.toSorted((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const round = (value: number): number => Math.round(value * 10) / 10;
  return {
    pictures: gaps.length,
    perSecond: round((gaps.length * 1000) / Math.max(total, 1)),
    longestMs: round(sorted.at(-1) ?? 0),
    late: gaps.filter((gap) => gap > usual * LATE).length,
    workMs: round(work.reduce((sum, one) => sum + one, 0) / Math.max(work.length, 1)),
    longestWorkMs: round(Math.max(...work, 0)),
  };
}
