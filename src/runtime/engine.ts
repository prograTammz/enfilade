import type { Intent } from '../controls/intent.ts';
import { buildHome } from '../home-builder/build-home.ts';
import { placeLamps } from '../home-builder/lamps.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import { findPartAt } from '../navigation/part-at.ts';
import { placeJoints } from '../home-builder/joints.ts';
import { findDoorAhead } from '../navigation/door-ahead.ts';
import { findControlAhead, findControlAt, listLightControls, type LightControl } from '../navigation/light-controls.ts';
import { chooseStart, createWalker, type Start } from '../navigation/walker.ts';
import { buildItemBlocks, buildSolids } from '../physics/solids.ts';
import { createWorld } from '../physics/world.ts';
import { createDrawing, type PictureSize, type View } from '../rendering/draw.ts';
import { loadLight } from '../rendering/light.ts';
import type { LoadFile } from '../rendering/pictures.ts';
import type { Home } from '../scene-contract/home.ts';
import { chooseTime, listTimes, switchesOf } from '../scene-contract/lamps.ts';
import { loadFurniture } from './load-furniture.ts';
import { createLoading, type Tell } from './loading.ts';

export type Ahead = { readonly kind: 'door' | 'part'; readonly isOpen: boolean } | { readonly kind: 'switch'; readonly isOn: boolean };

export interface LightSwitch {
  readonly id: string;
  readonly isOn: boolean;
}

export interface Engine {
  walk(intent: Intent, seconds: number): void;
  draw(view: View, open?: readonly string[]): boolean;
  readonly ahead: Ahead | null;
  useAhead(): void;
  useAt(across: number, up: number): void;
  readonly time: string;
  chooseTime(id: string): void;
  readonly switches: readonly LightSwitch[];
  turnSwitch(id: string): void;
  readonly stand: Start;
  resize(size: PictureSize): void;
}

export interface Choices {
  readonly hasContactShading?: boolean;
  readonly time?: string;
  readonly stand?: Start;
}

const FARTHEST_TAP = 4;
const ARMS_REACH = 1.9;

const wayAhead = ({ yaw, pitch }: View): Vec3 => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

export function lookFrom(position: Vec3, target: Vec3): View {
  const [x, y, z] = [target[0] - position[0], target[1] - position[1], target[2] - position[2]];
  return { position, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export async function startEngine(canvas: HTMLCanvasElement | OffscreenCanvas, home: Home, size: PictureSize, load: LoadFile, tell: Tell = () => {}, { time: wanted, stand, ...choices }: Choices = {}): Promise<Engine> {
  let time = chooseTime(home, wanted);
  const loading = createLoading({ building: 1, furniture: 3, physics: 2, drawing: 3, picture: 4 }, tell);
  const building = await loading.run('building', () => buildHome(home));
  const furniture = await loading.run('furniture', (tellShare) => loadFurniture(home, load, tellShare));
  const blocks = buildSolids(home, building.holes);
  const [world, drawing] = await Promise.all([
    loading.run('physics', () => createWorld([...blocks, ...furniture.placed.flatMap(buildItemBlocks)], building.swings, placeJoints(furniture.placed, furniture.made))),
    loading.run('drawing', () => loadLight(home, load, furniture.files).then((light) => createDrawing(canvas, { home, times: listTimes(home), time, building, blocks, furniture, light, ...choices }, size, load))),
  ]);
  const walker = createWalker(world, stand ?? chooseStart(home, building.holes));
  await loading.run('picture', () => drawing.getReady(walker.view));
  const [on, byHand] = [new Set(time.on), new Set<string>()];
  const controls = listLightControls(furniture.fittings, placeLamps(home.lamps, furniture.placed, furniture.made));
  const isLit = ({ switches }: LightControl): boolean => switches.some((id) => on.has(id));
  const turn = (switches: readonly string[], isOn: boolean): void => {
    for (const id of switches) {
      byHand.add(id);
      if (isOn) on.add(id);
      else on.delete(id);
    }
    drawing.turnSwitches(on);
  };
  const press = (control: LightControl): void => turn(control.switches, !isLit(control));
  return {
    get time() {
      return time.id;
    },
    chooseTime(id) {
      if (id === time.id) return;
      time = chooseTime(home, id);
      for (const name of switchesOf(home).keys()) {
        if (byHand.has(name)) continue;
        if (time.on.has(name)) on.add(name);
        else on.delete(name);
      }
      drawing.turnTo(time.id, on);
    },
    get switches() {
      return [...switchesOf(home).keys()].map((id) => ({ id, isOn: on.has(id) }));
    },
    turnSwitch: (id) => turn([id], !on.has(id)),
    get stand(): Start {
      const { position, yaw, pitch } = walker.view;
      return { place: [position[0], position[2]], yaw, pitch };
    },
    walk: (intent, seconds) => void drawing.draw(walker.update(intent, seconds), walker.doorTurns, seconds, walker.partShares),
    get ahead() {
      const control = findControlAhead(world, controls, walker.view);
      if (control) return { kind: 'switch', isOn: isLit(control) } as const;
      const part = findPartAt(world, walker.view.position, wayAhead(walker.view), ARMS_REACH);
      if (part) return { kind: 'part', isOpen: part.isOpening !== (part.place.joint.stretch !== undefined) } as const;
      const door = findDoorAhead(world, walker.view);
      return door && ({ kind: 'door', isOpen: door.isOpening } as const);
    },
    useAhead() {
      const control = findControlAhead(world, controls, walker.view);
      if (control) press(control);
      else (findPartAt(world, walker.view.position, wayAhead(walker.view), ARMS_REACH) ?? findDoorAhead(world, walker.view))?.use();
    },
    useAt(across, up) {
      const [from, direction] = [walker.view.position, drawing.aimAt(across, up)];
      const control = findControlAt(world, controls, from, direction);
      if (control) press(control);
      else {
        const hit = world.findHit(from, direction, FARTHEST_TAP);
        (findPartAt(world, from, direction, FARTHEST_TAP) ?? world.doors.find(({ swing }) => swing.id === hit?.id))?.use();
      }
    },
    draw: (view, open = []) => drawing.draw(view, building.swings.map(({ id, opens }) => (opens && open.includes(id) ? 1 : 0)), Infinity, world.parts.map(({ place }) => (open.includes(place.joint.id) || open.includes(place.placed.item.id) ? 1 : 0))),
    resize: drawing.resize,
  };
}
