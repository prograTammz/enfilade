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
