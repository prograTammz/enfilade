import { buildHome } from '../home-builder/build-home.ts';
import { findDaylight } from '../home-builder/daylight.ts';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { buildSolids } from '../physics/solids.ts';
import { startTracer, type Lighting } from '../rendering/bake.ts';
import { listShapes } from '../rendering/furniture-shapes.ts';
import { layOutItemLight, lightItems } from '../rendering/item-light.ts';
import { listLayers, type LightPair } from '../rendering/light.ts';
import { packTexels, writeLight } from '../rendering/light-file.ts';
import { findLightKey } from '../rendering/light-key.ts';
import { openPieces } from '../rendering/pieces.ts';
import { bakeProbes } from '../rendering/probe-light.ts';
import { layOutProbes } from '../rendering/probes.ts';
import { loadFurniture } from '../runtime/load-furniture.ts';
import { chooseTime } from '../scene-contract/lamps.ts';
import { loadFile, loadHome } from './load.ts';

const CORNERS_TOGETHER = 4;

async function toText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new FileReader();
  await new Promise((resolve) => {
    reader.onload = resolve;
    reader.readAsDataURL(new Blob([bytes]));
  });
  return (reader.result as string).split(',')[1]!;
}

export async function bakeHome(rays: number): Promise<string> {
  const home = await loadHome();
  const [time, building] = [chooseTime(home), buildHome(home)];
  const [blocks, probeLayout] = [buildSolids(home, building.holes), layOutProbes(home.rooms)];
  const furniture = await loadFurniture(home, loadFile, () => {});
  const piecesOf = await openPieces(furniture);
  const [shapes, itemLayout] = [listShapes(furniture, piecesOf, home), layOutItemLight(furniture.placed, piecesOf)];
  const trace = async (lighting: Lighting): Promise<LightPair> => {
    const tracer = await startTracer(home, time, building, blocks, loadFile, shapes, lighting);
    const surfaces = packTexels(await tracer.lightSurfaces(rays), 3);
    const probes = await bakeProbes(tracer, probeLayout, rays);
    const items = await lightItems(tracer, furniture.placed, piecesOf, itemLayout, Math.ceil(rays / CORNERS_TOGETHER));
    tracer.dispose();
    return { surfaces, probes, items };
  };
  const { sources, canBeShutOut } = findDaylight(home.rooms, building);
  const daylight: LightPair[] = [];
  for (const lighting of sources.length > 0 ? sources.map((through): Lighting => ({ kind: 'daylight', through })) : [{ kind: 'daylight' } as const]) daylight.push(await trace(lighting));
  const layers = listLayers({ daylight, even: canBeShutOut ? await trace({ kind: 'even' }) : null });
  const sky = time.sky && new Uint8Array(await (await loadFile(time.sky.picture)).arrayBuffer());
  return toText(await writeLight({ key: findLightKey(home, time, sky, furniture.files), size: LIGHT_SIZE, layers }));
}

Object.assign(globalThis, { bakeHome });
document.documentElement.dataset['state'] = 'ready';
