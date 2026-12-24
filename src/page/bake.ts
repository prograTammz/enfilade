import { buildHome, type Building } from '../home-builder/build-home.ts';
import { findDaylight } from '../home-builder/daylight.ts';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { buildSolids } from '../physics/solids.ts';
import { startTracer, type Lighting } from '../rendering/bake.ts';
import { listShapes } from '../rendering/furniture-shapes.ts';
import { layOutItemLight, lightItems } from '../rendering/item-light.ts';
import { listGlows } from '../rendering/glow-meshes.ts';
import { listLayers, type BakedLayer, type LightKind } from '../rendering/light.ts';
import { packTexels, writeLight } from '../rendering/light-file.ts';
import { findLightKey } from '../rendering/light-key.ts';
import { listLightParts, type LightPart } from '../rendering/light-parts.ts';
import { openPieces, type Furniture } from '../rendering/pieces.ts';
import { bakeProbes } from '../rendering/probe-light.ts';
import { layOutProbes } from '../rendering/probes.ts';
import { loadFurniture } from '../runtime/load-furniture.ts';
import type { Home } from '../scene-contract/home.ts';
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

function listLightings(part: LightPart, home: Home, building: Building, { placed, made }: Furniture): readonly (readonly [LightKind, Lighting])[] {
  if ('groups' in part) return part.groups.map(({ lamps }) => ['lamps', { kind: 'lamps', glows: listGlows(lamps, home, placed, made) }] as const);
  const { time } = part;
  const { sources, canBeShutOut } = findDaylight(home.rooms, building);
  const daylight = sources.length > 0 ? sources.map((through): Lighting => ({ kind: 'daylight', time, through })) : [{ kind: 'daylight', time } as const];
  return [...daylight.map((lighting) => ['daylight', lighting] as const), ...(canBeShutOut && home.lamps.length === 0 ? [['even', { kind: 'even' }] as const] : [])];
}

export async function bakeLight(file: string, rays: number): Promise<string> {
  const { home, building, furniture, piecesOf, blocks, probeLayout, shapes, itemLayout } = await (opened ??= openHome());
  const part = listLightParts(home).find((one) => one.file === file)!;
  const baked: BakedLayer[] = [];
  for (const [kind, lighting] of listLightings(part, home, building, furniture)) {
    const tracer = await startTracer(home, building, blocks, loadFile, shapes, lighting);
    const surfaces = packTexels(await tracer.lightSurfaces(rays), 3);
    const probes = await bakeProbes(tracer, probeLayout, rays);
    const items = await lightItems(tracer, furniture.placed, piecesOf, itemLayout, Math.ceil(rays / CORNERS_TOGETHER));
    tracer.dispose();
    baked.push([kind, { surfaces, probes, items }]);
  }
  const sky = 'time' in part && part.time.sky ? new Uint8Array(await (await loadFile(part.time.sky.picture)).arrayBuffer()) : null;
  return toText(await writeLight({ key: findLightKey(home, part, sky, furniture.files), size: LIGHT_SIZE, layers: listLayers(baked) }));
}

Object.assign(globalThis, { bakeLight });
document.documentElement.dataset['state'] = 'ready';
