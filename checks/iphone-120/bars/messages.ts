export interface Trial {
  readonly fullOnTop: boolean;
  readonly locked: boolean;
}

export type ToBars =
  | { readonly kind: 'start'; readonly canvas: OffscreenCanvas; readonly width: number; readonly height: number; readonly scale: number }
  | { readonly kind: 'screen'; readonly atMs: number }
  | { readonly kind: 'trial'; readonly trial: Trial }
  | { readonly kind: 'rest' };

export interface Drawn {
  readonly fps: number;
  readonly longestMs: number;
  readonly over12Ms: number;
}

export type FromBars = { readonly kind: 'ready' } | { readonly kind: 'rested'; readonly drawn: Drawn } | { readonly kind: 'failed'; readonly reason: string };
