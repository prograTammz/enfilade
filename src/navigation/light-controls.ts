import { placeOf, type Fitting } from '../home-builder/fittings.ts';
import type { PlacedLamp } from '../home-builder/lamps.ts';
import { dot3, minus3, type Vec3 } from '../home-builder/surface.ts';
import type { World } from '../physics/world.ts';
import type { View } from '../rendering/draw.ts';
import { switchOf } from '../scene-contract/lamps.ts';

export interface LightControl {
  readonly at: Vec3;
  readonly radius: number;
  readonly reach: number;
  readonly isOnWall: boolean;
  readonly item: string | null;
  readonly switches: readonly string[];
}

const PLATE_RADIUS = 0.06;
const LAMP_RADIUS = 0.08;
const FINGER = 0.02;
const FARTHEST_SWITCH = 4;
const FARTHEST_LAMP = 8;
const ARMS_REACH = 1.7;
const STRAIGHT_AHEAD = Math.cos((14 * Math.PI) / 180);
const NEARLY = 0.01;

export function listLightControls(fittings: readonly Fitting[], lamps: readonly PlacedLamp[]): readonly LightControl[] {
  const ofLamps = lamps.map(({ lamp, at }): LightControl => ({ at, radius: LAMP_RADIUS, reach: FARTHEST_LAMP, isOnWall: false, item: lamp.item ?? null, switches: [switchOf(lamp)] }));
  const onWalls = fittings.filter(({ kind }) => kind === 'switch').flatMap((fitting): readonly LightControl[] => {
    const switches = [...new Set(lamps.filter(({ room }) => room === fitting.room.id).map(({ lamp }) => switchOf(lamp)))];
    return switches.length > 0 ? [{ at: placeOf(fitting), radius: PLATE_RADIUS, reach: FARTHEST_SWITCH, isOnWall: true, item: null, switches }] : [];
  });
  return [...onWalls, ...ofLamps];
}

function canSee(world: World, from: Vec3, { at, radius }: LightControl): boolean {
  const way = minus3(at, from);
  const distance = Math.hypot(...way);
  const hit = world.findHit(from, way.map((part) => part / distance) as unknown as Vec3, distance);
  return !hit || hit.distance > distance - radius - NEARLY;
}

export function findControlAt(world: World, controls: readonly LightControl[], from: Vec3, direction: Vec3): LightControl | null {
  const hit = world.findHit(from, direction, FARTHEST_LAMP);
  const held = controls.find(({ item }) => item !== null && item === hit?.id);
  if (held) return held;
  const aimed = controls.flatMap((control) => {
    const way = minus3(control.at, from);
    const ahead = dot3(way, direction);
    const aside = Math.hypot(...way.map((part, axis) => part - direction[axis]! * ahead));
    const isAimedAt = ahead > 0 && ahead < control.reach && aside < control.radius + ahead * FINGER;
    return isAimedAt && canSee(world, from, control) ? [{ control, aside }] : [];
  });
  return aimed.toSorted((a, b) => a.aside - b.aside)[0]?.control ?? null;
}

export function findControlAhead(world: World, controls: readonly LightControl[], { position, yaw }: Pick<View, 'position' | 'yaw'>): LightControl | null {
  const near = controls.flatMap((control) => {
    const [x, , z] = minus3(control.at, position);
    const distance = Math.hypot(x, z);
    const straightness = -(x * Math.sin(yaw) + z * Math.cos(yaw)) / distance;
    return control.isOnWall && distance < ARMS_REACH && straightness > STRAIGHT_AHEAD && canSee(world, position, control) ? [{ control, straightness }] : [];
  });
  return near.toSorted((a, b) => b.straightness - a.straightness)[0]?.control ?? null;
}
