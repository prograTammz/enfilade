import { expect, test } from '@playwright/test';
import { aimBeam, shineAt } from '../src/rendering/glow.ts';
import { copyHome, withoutTrim } from './homes.ts';
import { brightness, spread, type Place } from './places.ts';
import { runInPage } from './run-in-page.ts';
import { see } from './see.ts';

test.describe.configure({ timeout: 120_000 });

const RAYS = 4096;
const UP: Place = [0, 1, 0];
const CENTRE = { room: 'room', at: [2.5, 2], height: 2 };
const LAMP = { id: 'lamp', lumens: 1000, kelvin: 4000 };
const HOLDER = { id: 'floor-lamp', make: { kind: 'floor-lamp', tall: 1.6, wide: 0.42, material: 'black', shade: 'linen' }, room: 'room', at: [2.5, 2], turn: 0 };

const lightFacing = (spots: readonly { readonly place: Place; readonly facing: Place }[], change: (home: any) => void): Promise<readonly number[]> =>
  copyHome('sunny', withoutTrim((home: any) => {
    home.rooms[0] = { ...home.rooms[0], floor: 'black', walls: 'black', ceiling: 'black' };
    Object.assign(home, { items: [], openings: [], materials: [{ id: 'black', colour: '#000000', roughness: 1 }, { id: 'linen', colour: '#e8dcc4', roughness: 1 }], lamps: [{ ...LAMP, ...CENTRE }] });
    home.openings = [{ id: 'front-door', kind: 'door', wall: ['room', 1], at: 0.5, width: 0.9, height: 2.1, hinge: 'start', swing: 'in' }];
    change(home);
  }), (folder) => runInPage(folder, 'lightFromLamps', [spots, RAYS]));

const lightOn = (places: readonly Place[], facing: Place, change: (home: any) => void): Promise<readonly number[]> => lightFacing(places.map((place) => ({ place, facing })), change);

test('a bare bulb lights a black room as much as physics says', async () => {
  const places = spread(0.3, 4.7, 12).map((x): Place => [x, 0, 2.2]);
  const found = await lightOn(places, UP, () => {});
  const wanted = places.map(([x, , z]) => {
    const squared = (x - 2.5) ** 2 + 2 ** 2 + (z - 2) ** 2;
    return (1 / (4 * Math.PI * squared)) * (2 / Math.sqrt(squared));
  });
  found.forEach((light, index) => expect(Math.abs(light / wanted[index]! - 1), `at ${places[index]}: ${light} instead of ${wanted[index]}`).toBeLessThan(0.05));
});

test('a spot lights the floor under it as its beam says, and nothing beyond', async () => {
  const { depth, share } = aimBeam(40);
  const angles = [0, 8, 14, 20, 26, 32].map((degrees) => (degrees * Math.PI) / 180);
  const beyond = Math.atan(2 / depth) + 0.05;
  const found = await lightOn([...angles, beyond].map((angle): Place => [2.5 + 2 * Math.tan(angle), 0, 2]), UP, (home) => (home.lamps[0].beam = 40));
  angles.forEach((angle, index) => {
    const wanted = ((shineAt(depth, angle) / share) * Math.cos(angle) ** 3) / 2 ** 2;
    expect(Math.abs(found[index]! / wanted - 1), `at ${index}: ${found[index]} instead of ${wanted}`).toBeLessThan(0.1);
  });
  expect(found.at(-1)!).toBeLessThan(found[0]! * 0.002);
});

test('light leaves a lampshade above and below, and only softly through the cloth', async () => {
  const found = await lightFacing([-60, 0, 60].map((degrees) => {
    const [out, up] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    return { place: [2.5 + out, 1.47 + up, 2], facing: [-out, -up, 0] };
  }), (home) => {
    home.items = [HOLDER];
    home.lamps = [{ ...LAMP, item: 'floor-lamp' }];
  });
  const [below, behindCloth, above] = found;
  expect(behindCloth!).toBeGreaterThan(0.005);
  expect(Math.min(below!, above!), String(found)).toBeGreaterThan(behindCloth! * 1.2);
});

test('two lamps together give the sum of what each gives alone', async () => {
  const places = spread(0.4, 4.6, 8).map((x): Place => [x, 0, 1.2]);
  const lamps = [{ ...LAMP, room: 'room', at: [1.2, 1], height: 2 }, { ...LAMP, id: 'other', room: 'room', at: [3.8, 3], height: 1.2 }];
  const white = [{ id: 'black', colour: '#d8d2c8', roughness: 1 }, { id: 'linen', colour: '#e8dcc4', roughness: 1 }];
  const [first, second, both] = await Promise.all([[lamps[0]], [lamps[1]], lamps].map((own) => lightOn(places, UP, (home) => Object.assign(home, { lamps: own, materials: white }))));
  both!.forEach((light, index) => expect(Math.abs(light / (first![index]! + second![index]!) - 1), `at ${places[index]}`).toBeLessThan(0.02));
});

test('the sun outside does not reach into the fitting of a ceiling spot', async () => {
  const fitting = spread(0, 330, 12).map((degrees): Place => {
    const turn = (degrees * Math.PI) / 180;
    return [2.5 + 0.029 * Math.cos(turn), 2.695, 2 + 0.029 * Math.sin(turn)];
  });
  const seeUnder = (sun: { compass: number; height: number } | null) => see((home) => {
    home.openings = home.openings.filter(({ kind }: { kind: string }) => kind !== 'window');
    home.lamps = [{ ...LAMP, room: 'main', at: [2.5, 2], height: 2.7, beam: 60, switch: 'spot' }];
    home.times = [{ id: 'day', sun, sky: null, on: [] }];
  }, [2.5, 1.6, 2.35], [2.5, 2.7, 2], fitting);
  const [shaded, sunny] = await Promise.all([seeUnder(null), seeUnder({ compass: 200, height: 40 })]);
  sunny.forEach((part, index) => expect(Math.abs(brightness(part) - brightness(shaded[index]!)), `${sunny.map(brightness)} instead of ${shaded.map(brightness)}`).toBeLessThan(12));
});

const seeSpot = (from: Place, look: Place, places: readonly Place[], change: (home: any) => void = () => {}): ReturnType<typeof see> => see((home) => {
  home.items = [];
  home.lamps = [{ ...LAMP, room: 'main', at: [2.5, 2], height: 2.7, beam: 60 }];
  change(home);
  home.times = [{ id: 'day', sun: { compass: 200, height: 40 }, sky: null, on: home.lamps.map(({ id }: { id: string }) => id) }];
}, from, look, places);

const AROUND: readonly Place[] = [0.1, 0.55].flatMap((away) => [[2.5 - away, 2.7, 2], [2.5 + away, 2.7, 2]] as const);
const compareAround = (seen: Awaited<ReturnType<typeof see>>): number => {
  const [nearLeft, nearRight, farLeft, farRight] = seen.map(brightness) as [number, number, number, number];
  return (nearLeft + nearRight) / (farLeft + farRight);
};

test('a spot has a glare around it for an eye inside its beam, and none for an eye outside', async () => {
  const [inside, outside] = await Promise.all([seeSpot([2.5, 1.2, 2.3], [2.5, 2.7, 2], AROUND), seeSpot([2.5, 2, 3.9], [2.5, 2.7, 2], AROUND)]);
  expect(compareAround(inside)).toBeGreaterThan(1.15);
  expect(Math.abs(compareAround(outside) - 1)).toBeLessThan(0.03);
});

test('a wall between the eye and a spot hides all of its glare', async () => {
  const [eye, lamp]: readonly [Place, Place] = [[4.2, 1.2, 3.1], [5.8, 2.7, 3.2]];
  const onWall = (5 - eye[0]) / (lamp[0] - eye[0]);
  const [y, z] = [eye[1] + (lamp[1] - eye[1]) * onWall, eye[2] + (lamp[2] - eye[2]) * onWall];
  const places = [0, 0.04, 0.1, 0.2].map((away): Place => [5, y, z + away]);
  const [behind, without] = await Promise.all([[{ ...LAMP, room: 'side', at: [lamp[0], lamp[2]], height: lamp[1], beam: 120 }], []].map((lamps) => seeSpot(eye, lamp, places, (home) => (home.lamps = lamps))));
  expect(behind!.map(brightness)).toEqual(without!.map(brightness));
});
