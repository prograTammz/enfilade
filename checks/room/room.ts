// The test room shared by every check. All lengths are in metres, with y up.
// The main room is x 0 to 5 and z 0 to 4. The dark second room is through the doorway, at higher x.

export type Vec3 = readonly [x: number, y: number, z: number];

export interface Solid {
  readonly id: string;
  readonly kind: 'building' | 'furniture';
  readonly centre: Vec3;
  readonly size: Vec3;
  readonly colour: number;
}

export const HEIGHT = 2.7;
export const MAIN = { width: 5, depth: 4 } as const;
export const DARK = { width: 3, depth: 4 } as const;
export const DIVIDER = 0.12;
export const OUTER_WALL = 0.2;
export const DOORWAY = { fromZ: 1.6, toZ: 2.4, top: 2.1 } as const;
export const WINDOW = { fromX: 1.5, toX: 3.5, bottom: 0.9, top: 2.3 } as const;

/** Just above the lamp's pole. */
export const LAMP_LIGHT: Vec3 = [0.5, 1.6, 3.5];
/** Points from the sun into the room, down through the window. */
export const SUN_DIRECTION: Vec3 = [0.35, -0.8, 1];

export interface View {
  readonly from: Vec3;
  readonly to: Vec3;
}

/** Fixed places to look from, so people and scripts see the same thing. */
export const VIEWS: Readonly<Record<'main' | 'window' | 'dark', View>> = {
  main: { from: [0.5, 1.6, 0.6], to: [3.2, 1, 2.5] },
  window: { from: [4.4, 1.6, 3.4], to: [1.6, 1.2, 0.8] },
  dark: { from: [7.6, 1.6, 0.6], to: [5.1, 1, 2.6] },
};

const WALLS = 0xe8e4dc;
const END = MAIN.width + DIVIDER + DARK.width;

/** A box from its two opposite corners, which is easier to read for walls than a centre and a size. */
function box(id: string, kind: Solid['kind'], colour: number, from: Vec3, to: Vec3): Solid {
  return {
    id,
    kind,
    colour,
    centre: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
  };
}

const wall = (id: string, from: Vec3, to: Vec3): Solid => box(id, 'building', WALLS, from, to);

export const SOLIDS: readonly Solid[] = [
  box('floor', 'building', 0xa9805a, [-OUTER_WALL, -0.1, -OUTER_WALL], [END + OUTER_WALL, 0, MAIN.depth + OUTER_WALL]),
  box('ceiling', 'building', 0xf4f2ee, [-OUTER_WALL, HEIGHT, -OUTER_WALL], [END + OUTER_WALL, HEIGHT + 0.1, MAIN.depth + OUTER_WALL]),

  wall('wall-west', [-OUTER_WALL, 0, 0], [0, HEIGHT, MAIN.depth]),
  wall('wall-east', [END, 0, 0], [END + OUTER_WALL, HEIGHT, DARK.depth]),
  wall('wall-south', [-OUTER_WALL, 0, MAIN.depth], [END + OUTER_WALL, HEIGHT, MAIN.depth + OUTER_WALL]),

  // The north wall, in four pieces around the window.
  wall('north-left', [-OUTER_WALL, 0, -OUTER_WALL], [WINDOW.fromX, HEIGHT, 0]),
  wall('north-right', [WINDOW.toX, 0, -OUTER_WALL], [END + OUTER_WALL, HEIGHT, 0]),
  wall('north-below-window', [WINDOW.fromX, 0, -OUTER_WALL], [WINDOW.toX, WINDOW.bottom, 0]),
  wall('north-above-window', [WINDOW.fromX, WINDOW.top, -OUTER_WALL], [WINDOW.toX, HEIGHT, 0]),

  // The wall between the rooms, in three pieces around the doorway.
  wall('divider-north', [MAIN.width, 0, 0], [MAIN.width + DIVIDER, HEIGHT, DOORWAY.fromZ]),
  wall('divider-south', [MAIN.width, 0, DOORWAY.toZ], [MAIN.width + DIVIDER, HEIGHT, MAIN.depth]),
  wall('divider-above-door', [MAIN.width, DOORWAY.top, DOORWAY.fromZ], [MAIN.width + DIVIDER, HEIGHT, DOORWAY.toZ]),

  box('sofa', 'furniture', 0x4f6d7a, [1.5, 0, 3.05], [3.5, 0.8, 3.95]),
  box('table', 'furniture', 0x7a4f32, [1.9, 0, 1.9], [3.1, 0.45, 2.5]),
  box('lamp-pole', 'furniture', 0x2b2b2b, [0.48, 0, 3.48], [0.52, 1.5, 3.52]),
];
