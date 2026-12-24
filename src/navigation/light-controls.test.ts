import { beforeAll, describe, expect, test } from 'vitest';
import { placeFittings, placeOf } from '../home-builder/fittings.ts';
import { placeLamps } from '../home-builder/lamps.ts';
import { findHoles } from '../home-builder/openings.ts';
import { minus3, type Vec3 } from '../home-builder/surface.ts';
import { buildSolids } from '../physics/solids.ts';
import { createWorld, type World } from '../physics/world.ts';
import { checkHome } from '../scene-contract/check-home.ts';
import { findControlAhead, findControlAt, listLightControls, type LightControl } from './light-controls.ts';

const { home } = checkHome(JSON.stringify({
  format: 1,
  rooms: [
    { id: 'main', outline: [[0, 0], [5, 0], [5, 4], [0, 4]], height: 2.6, floor: 'oak' },
    { id: 'side', outline: [[5.12, 0], [8.12, 0], [8.12, 4], [5.12, 4]], height: 2.6, floor: 'oak' },
    { id: 'store', outline: [[0, 4.12], [5, 4.12], [5, 6], [0, 6]], height: 2.6, floor: 'oak' },
  ],
  openings: [
    { id: 'between', kind: 'door', wall: ['main', 1], at: 1.6, width: 0.8, height: 2.1, hinge: 'start', swing: 'in' },
    { id: 'front-door', kind: 'door', wall: ['main', 3], at: 1, width: 0.9, height: 2.1, hinge: 'end', swing: 'in' },
    { id: 'store-door', kind: 'door', wall: ['main', 2], at: 2, width: 0.8, height: 2.1, hinge: 'start', swing: 'in' },
  ],
  items: [],
  materials: [{ id: 'oak', colour: '#806040', roughness: 0.7 }],
  lamps: [
    { id: 'spot', room: 'main', at: [1.5, 1], height: 2.6, lumens: 400, kelvin: 3000, beam: 60 },
    { id: 'strip', room: 'main', at: [3.5, 1], height: 2.6, lumens: 400, kelvin: 3000, switch: 'shelf' },
    { id: 'other', room: 'side', at: [6.5, 2], height: 2.6, lumens: 400, kelvin: 3000 },
  ],
}));

const EYE = 1.6;
const towards = (from: Vec3, to: Vec3): Vec3 => {
  const way = minus3(to, from);
  return way.map((part) => part / Math.hypot(...way)) as unknown as Vec3;
};
const turnTowards = (from: Vec3, to: Vec3): number => Math.atan2(from[0] - to[0], from[2] - to[2]);

describe('light controls', () => {
  let world: World;
  const fittings = placeFittings(home!, []);
  const controls = listLightControls(fittings, placeLamps(home!.lamps, [], new Map()));
  const inRoom = (room: string): readonly Vec3[] => fittings.filter((one) => one.kind === 'switch' && one.room.id === room).map(placeOf);
  const named = (control: LightControl | null): readonly string[] | undefined => control?.switches;

  beforeAll(async () => {
    world = await createWorld(buildSolids(home!, findHoles(home!)));
    world.body.placeAt(2.5, 2);
  });

  test('a wall switch works all the lamps of its room, and does nothing in a room without lamps', () => {
    expect(inRoom('main')).toHaveLength(3);
    expect(inRoom('store')).toHaveLength(1);
    for (const at of inRoom('main')) expect(controls.find((one) => one.at.join() === at.join())!.switches).toEqual(['spot', 'shelf']);
    for (const at of inRoom('side')) expect(controls.find((one) => one.at.join() === at.join())!.switches).toEqual(['other']);
    expect(controls.some((one) => one.at.join() === inRoom('store')[0]!.join())).toBe(false);
  });

  test('a tap on a wall switch or on a lamp finds it, and a tap beside it finds nothing', () => {
    const from: Vec3 = [2.5, EYE, 2];
    for (const at of inRoom('main')) {
      expect(named(findControlAt(world, controls, from, towards(from, at)))).toEqual(['spot', 'shelf']);
      expect(findControlAt(world, controls, from, towards(from, [at[0], at[1] + 0.35, at[2]]))).toBeNull();
    }
    expect(named(findControlAt(world, controls, from, towards(from, [1.5, 2.6, 1])))).toEqual(['spot']);
    expect(named(findControlAt(world, controls, from, towards(from, [3.5, 2.6, 1])))).toEqual(['shelf']);
  });

  test('a tap never reaches through a wall', () => {
    const from: Vec3 = [2.5, EYE, 2];
    for (const at of [...inRoom('side'), [6.5, 2.6, 2] as Vec3]) expect(named(findControlAt(world, controls, from, towards(from, at))) ?? []).not.toContain('other');
  });

  test('a visitor close to a switch and turned to it can press it, but not from far away or turned to the door', () => {
    const at = inRoom('main').find(([x]) => x === 5)!;
    const [near, far]: readonly [Vec3, Vec3] = [[4, EYE, at[2]], [2, EYE, at[2]]];
    const press = (position: Vec3, yaw: number): readonly string[] | undefined => named(findControlAhead(world, controls, { position, yaw }));
    expect(press(near, turnTowards(near, at))).toEqual(['spot', 'shelf']);
    expect(press(far, turnTowards(far, at))).toBeUndefined();
    expect(press(near, turnTowards(near, at) + Math.PI)).toBeUndefined();
    const facingDoor: Vec3 = [4, EYE, 2];
    expect(press(facingDoor, turnTowards(facingDoor, [5, EYE, 2]))).toBeUndefined();
  });
});
