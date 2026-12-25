import type { Daytime } from '../scene-contract/lamps.ts';

export interface Hour {
  readonly time: Daytime;
  readonly share: number;
}

export interface Clock {
  readonly hours: readonly Hour[];
  readonly gone: number;
  turnTo(id: string): void;
  pass(seconds: number): boolean;
}

const SECONDS_TO_CHANGE = 1.5;

const ease = (share: number): number => share * share * (3 - 2 * share);

export function createClock(times: readonly Daytime[], first: string): Clock {
  const hours = times.map((time) => ({ time, share: Number(time.id === first) }));
  let wanted = first;
  let before = hours.map(({ share }) => share);
  let done = 1;
  return {
    hours,
    get gone() {
      return ease(done);
    },
    turnTo(id) {
      if (id === wanted) return;
      [wanted, before, done] = [id, hours.map(({ share }) => share), 0];
    },
    pass(seconds) {
      if (done === 1) return false;
      done = Math.min(done + seconds / SECONDS_TO_CHANGE, 1);
      hours.forEach((hour, index) => void (hour.share = before[index]! + (Number(hour.time.id === wanted) - before[index]!) * ease(done)));
      return true;
    },
  };
}
