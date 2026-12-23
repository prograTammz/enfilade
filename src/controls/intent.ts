export interface Intent {
  readonly forward: number;
  readonly right: number;
  readonly turn: number;
  readonly tilt: number;
  readonly hurry: boolean;
}

export const STILL: Intent = { forward: 0, right: 0, turn: 0, tilt: 0, hurry: false };

export interface Controls {
  read(seconds: number): Intent;
  letGo(): void;
}

export const fade = (seconds: number, over: number): number => 1 - Math.exp(-seconds / over);

export function joinIntents(a: Intent, b: Intent): Intent {
  const [forward, right] = [a.forward + b.forward, a.right + b.right];
  const length = Math.max(Math.hypot(forward, right), 1);
  return { forward: forward / length, right: right / length, turn: a.turn + b.turn, tilt: a.tilt + b.tilt, hurry: a.hurry || b.hurry };
}
