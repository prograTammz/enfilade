import { HANDLE_FROM_EDGE, HANDLE_REACH, LEAF_GAP, LEAF_THICKNESS, type Swing } from '../scene-contract/doors.ts';
import type { Vec3 } from './surface.ts';

const HANDLE_HEIGHT = 1.02;
const LEVER = { length: 0.12, thickness: 0.018 };
const ROSE = { size: 0.05, depth: 0.008 };

export interface Box {
  readonly finish: string;
  readonly centre: Vec3;
  readonly size: Vec3;
}

export function buildDoorBoxes({ width, height }: Swing): readonly Box[] {
  const leaf: Box = { finish: 'door', centre: [width / 2, height / 2, LEAF_THICKNESS / 2], size: [width - LEAF_GAP * 2, height - LEAF_GAP * 2, LEAF_THICKNESS] };
  const across = width - HANDLE_FROM_EDGE;
  const handles = [-1, 1].flatMap((face): readonly Box[] => {
    const surface = face < 0 ? 0 : LEAF_THICKNESS;
    const neck = HANDLE_REACH - LEVER.thickness;
    return [
      { finish: 'metal', centre: [across, HANDLE_HEIGHT, surface + (face * ROSE.depth) / 2], size: [ROSE.size, ROSE.size, ROSE.depth] },
      { finish: 'metal', centre: [across, HANDLE_HEIGHT, surface + (face * neck) / 2], size: [LEVER.thickness, LEVER.thickness, neck] },
      { finish: 'metal', centre: [across - LEVER.length / 2 + LEVER.thickness / 2, HANDLE_HEIGHT, surface + face * (HANDLE_REACH - LEVER.thickness / 2)], size: [LEVER.length, LEVER.thickness, LEVER.thickness] },
    ];
  });
  return [leaf, ...handles];
}
