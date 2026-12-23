import { HANDLE_FROM_EDGE, HANDLE_REACH, LEAF_GAP, LEAF_THICKNESS, leafPoint, type Swing } from '../scene-contract/doors.ts';
import { fillAround, type Frame, type Surface, type Vec3 } from './surface.ts';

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

export interface Leaf {
  readonly front: Surface;
  readonly back: Surface;
}

export function buildLeaf(swing: Swing): Leaf {
  const { id, closed, into, width, height, room } = swing;
  const build = (name: string, depth: number, facing: 1 | -1): Surface => {
    const [x, z] = leafPoint(swing, 0, 0, depth);
    const frame: Frame = { origin: [x, 0, z], across: [closed[0], 0, closed[1]], up: [0, 1, 0], normal: [into[0] * facing, 0, into[1] * facing] };
    return { id: `${id}/${name}`, part: 'door', room: room.id, finish: 'door', frame, corners: fillAround(frame, { left: 0, right: width, low: 0, high: height }, []) };
  };
  return { front: build('front', 0, 1), back: build('back', LEAF_THICKNESS, -1) };
}
