export type Vec3 = readonly [x: number, y: number, z: number];

export interface Scene {
  readonly models: readonly { readonly name: string; readonly model: string; readonly matrix: readonly number[] }[];
  readonly times: readonly { readonly id: string; readonly sun: { readonly compass: number; readonly height: number } | null; readonly sky: { readonly picture: string; readonly sunAt: number } | null }[];
}

const SPOTS: readonly (readonly [from: Vec3, at: Vec3])[] = [
  [[4.6, 1.6, 3.6], [1, 1.2, 1]],
  [[3.2, 1.3, 2.6], [2.8, 0.5, 0.6]],
  [[1.6, 1.3, 1.6], [0.4, 0.9, 0.5]],
  [[6.4, 1.6, 3.4], [3.4, 0, 5]],
  [[2.2, 1.2, 2], [3.4, 0.5, 0.6]],
];
const WALK: readonly Vec3[] = [[6.6, 1.6, 2.2], [4.2, 1.6, 2.6], [1.7, 1.6, 3.6], [3.2, 1.6, 5], [6.7, 1.6, 4.9], [6.6, 1.6, 2.2]];
const WALK_SECONDS = 20;
const SETTLE_SECONDS = 2;

const wanted = new URLSearchParams(location.search);
const findSpot = (): number => Number(location.hash.slice(1) || 0);
export const night = wanted.get('time') === 'night';
export const isWalk = wanted.has('speed');
export const model = (name: string): string => `/home/models/${name}.glb`;
export const loadScene = async (): Promise<Scene> => (await fetch('/shared/scene.json')).json();
export const ROOM = '/shared/room.glb';
export const LAMP: Vec3 = [0.36, 1.42, 2.36];

export function towardsSun({ compass, height }: { readonly compass: number; readonly height: number }): Vec3 {
  const [turn, up] = [(compass * Math.PI) / 180, (height * Math.PI) / 180];
  return [Math.cos(up) * Math.sin(turn), Math.sin(up), -Math.cos(up) * Math.cos(turn)];
}

export function findView(seconds: number): readonly [from: Vec3, at: Vec3] {
  if (!isWalk) return SPOTS[findSpot()]!;
  const place = (time: number): Vec3 => {
    const along = (((time / WALK_SECONDS) % 1) + 1) % 1 * (WALK.length - 1);
    const [from, to] = [WALK[Math.floor(along)]!, WALK[Math.floor(along) + 1]!];
    return [0, 1, 2].map((axis) => from[axis]! + (to[axis]! - from[axis]!) * (along % 1)) as unknown as Vec3;
  };
  const [here, ahead] = [place(seconds), place(seconds + 1.2)];
  return [here, [ahead[0], 1.35, ahead[2]]];
}

export function run(draw: (seconds: number, view: ReturnType<typeof findView>) => void): void {
  const page = document.documentElement.dataset;
  const waits: number[] = [];
  let [start, last, drawn, spot, since] = [0, 0, 0, findSpot(), 0];
  const step = (now: number): void => {
    start ||= now;
    const seconds = (now - start) / 1000;
    draw(seconds, findView(seconds));
    drawn += 1;
    if (drawn === 1) page['first'] = String(Math.round(performance.now()));
    if (seconds > SETTLE_SECONDS) waits.push(now - last);
    last = now;
    if (spot !== findSpot()) [spot, since] = [findSpot(), drawn];
    if (drawn - since === 120) page['ready'] = String(spot);
    if (isWalk && seconds > WALK_SECONDS + SETTLE_SECONDS) {
      const whole = waits.reduce((sum, wait) => sum + wait, 0);
      page['speed'] = JSON.stringify({ perSecond: +((waits.length * 1000) / whole).toFixed(1), longest: +Math.max(...waits).toFixed(1), late: waits.filter((wait) => wait > 12.5).length, of: waits.length });
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
