export type Tell = (share: number) => void;

export interface Loading<Step extends string> {
  run<Result>(step: Step, work: (tell: Tell) => Result | Promise<Result>): Promise<Result>;
}

export function createLoading<Step extends string>(weights: Readonly<Record<Step, number>>, report: Tell): Loading<Step> {
  const steps = Object.keys(weights) as Step[];
  const total = steps.reduce((sum, step) => sum + weights[step], 0);
  const done = new Map<Step, number>();
  const tell = (step: Step, share: number): void => {
    done.set(step, Math.max(done.get(step) ?? 0, Math.min(share, 1)));
    report(steps.reduce((sum, one) => sum + weights[one] * (done.get(one) ?? 0), 0) / total);
  };
  return {
    async run(step, work) {
      const result = await work((share) => tell(step, share));
      tell(step, 1);
      return result;
    },
  };
}
