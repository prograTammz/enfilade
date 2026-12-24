import { buildHome } from '../home-builder/build-home.ts';
import { LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { buildSolids } from '../physics/solids.ts';
import { startTracer } from '../rendering/bake.ts';
import { DAYLIGHT, DAYLIGHT_PROBES, packTexels, writeLight } from '../rendering/light-file.ts';
import { findLightKey } from '../rendering/light-key.ts';
import { bakeProbes } from '../rendering/probe-light.ts';
import { layOutProbes } from '../rendering/probes.ts';
import { loadFile, loadHome } from './load.ts';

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
  const building = buildHome(home);
  const tracer = await startTracer(home, building, buildSolids(home, building.holes), loadFile);
  const colours = await tracer.lightSurfaces(rays);
  const probes = await bakeProbes(tracer, layOutProbes(home.rooms), rays);
  tracer.dispose();
  const sky = home.sky && new Uint8Array(await (await loadFile(home.sky.picture)).arrayBuffer());
  return toText(await writeLight({ key: findLightKey(home, sky), size: LIGHT_SIZE, layers: [{ name: DAYLIGHT, texels: packTexels(colours, 3) }, { name: DAYLIGHT_PROBES, texels: probes }] }));
}

Object.assign(globalThis, { bakeHome });
document.documentElement.dataset['state'] = 'ready';
