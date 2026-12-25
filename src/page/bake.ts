import { buildHome } from '../home-builder/build-home.ts';
import { findDaylight } from '../home-builder/daylight.ts';
import { placeJoints } from '../home-builder/joints.ts';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { findDaySources } from '../home-builder/windows.ts';
import { buildSolids } from '../physics/solids.ts';
import { startTracer, type Lighting, type Tracer } from '../rendering/bake.ts';
import { findClothGlow } from '../rendering/cloth-glow.ts';
import { listShapes } from '../rendering/furniture-shapes.ts';
import { layOutItemLight, lightItems } from '../rendering/item-light.ts';
import type { Glow } from '../rendering/glow.ts';
import { knowColours, listGlows } from '../rendering/glow-meshes.ts';
import { listLayers, type BakedLayer, type LightPair } from '../rendering/light.ts';
import { packTexels, writeLight } from '../rendering/light-file.ts';
import { findLightKey } from '../rendering/light-key.ts';
import { listLightParts } from '../rendering/light-parts.ts';
import { openPieces } from '../rendering/pieces.ts';
import { bakeProbes } from '../rendering/probe-light.ts';
import { layOutProbes } from '../rendering/probes.ts';
import { loadFurniture } from '../runtime/load-furniture.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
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

async function openHome() {
  const home = await loadHome();
  const building = buildHome(home);
  const furniture = await loadFurniture(home, loadFile, () => {});
  const piecesOf = await openPieces(furniture);
  return { home, building, furniture, piecesOf, blocks: buildSolids(home, building.holes), probeLayout: layOutProbes(home.rooms), shapes: listShapes(furniture, piecesOf, home), itemLayout: layOutItemLight(furniture.placed, piecesOf) };
}

let opened: ReturnType<typeof openHome> | null = null;

type Opened = Awaited<ReturnType<typeof openHome>>;

async function bakeLayer({ home, building, furniture, piecesOf, blocks, probeLayout, shapes, itemLayout }: Opened, lighting: Lighting, rays: number, inspect: (tracer: Tracer) => Promise<void> = async () => {}): Promise<LightPair> {
  const tracer = await startTracer(home, building, blocks, loadFile, shapes, lighting);
  const surfaces = packTexels(await tracer.lightSurfaces(rays), 3);
  const probes = await bakeProbes(tracer, probeLayout, rays);
  const items = await lightItems(tracer, furniture.placed, piecesOf, itemLayout, Math.ceil(rays / CORNERS_TOGETHER));
  await inspect(tracer);
  tracer.dispose();
  return { surfaces, probes, items };
}

async function bakeDaylight(opened: Opened, time: Daytime, rays: number): Promise<readonly BakedLayer[]> {
  const { home, building, furniture: { placed, made } } = opened;
  const sources = findDaySources(home.rooms, home.items, building);
  if (sources.length === 0) return [['daylight', await bakeLayer(opened, { kind: 'daylight', time }, rays)]];
  const [joints, colourOf] = [placeJoints(placed, made), knowColours(home)];
  const baked: BakedLayer[] = [];
  for (const { windows, covers } of sources) {
    const glows: Glow[] = [];
    baked.push(['daylight', await bakeLayer(opened, { kind: 'daylight', time, through: windows }, rays, async (tracer) => {
      for (const { curtain, material } of covers) glows.push(await findClothGlow(tracer, joints.find(({ joint }) => joint.id === curtain)!, colourOf(material), rays));
    })]);
    if (glows.length > 0) baked.push(['shut', await bakeLayer(opened, { kind: 'lamps', glows }, rays)]);
  }
  return baked;
}

export async function bakeLight(file: string, rays: number): Promise<string> {
  const { home, building, furniture } = await (opened ??= openHome());
  const part = listLightParts(home).find((one) => one.file === file)!;
  const baked: BakedLayer[] = [];
  if ('groups' in part) {
    for (const { lamps } of part.groups) baked.push(['lamps', await bakeLayer(await opened, { kind: 'lamps', glows: listGlows(lamps, home, furniture.placed, furniture.made) }, rays)]);
  } else {
    baked.push(...(await bakeDaylight(await opened, part.time, rays)));
    if (home.lamps.length === 0 && findDaylight(home.rooms, building).canBeShutOut) baked.push(['even', await bakeLayer(await opened, { kind: 'even' }, rays)]);
  }
  const sky = 'time' in part && part.time.sky ? new Uint8Array(await (await loadFile(part.time.sky.picture)).arrayBuffer()) : null;
  return toText(await writeLight({ key: findLightKey(home, part, sky, furniture.files), size: LIGHT_SIZE, layers: listLayers(baked) }));
}

Object.assign(globalThis, { bakeLight });
document.documentElement.dataset['state'] = 'ready';
