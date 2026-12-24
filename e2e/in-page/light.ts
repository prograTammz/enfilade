import { buildHome, type Building } from '../../src/home-builder/build-home.ts';
import { LIGHT_SIZE, lightCoordinates } from '../../src/home-builder/light-layout.ts';
import type { Vec3 } from '../../src/home-builder/surface.ts';
import { loadFile, loadHome } from '../../src/page/load.ts';
import { buildSolids } from '../../src/physics/solids.ts';
import { startTracer, type Tracer } from '../../src/rendering/bake.ts';
import type { Home } from '../../src/scene-contract/home.ts';

export interface Compared {
  readonly wanted: readonly number[];
  readonly found: readonly number[];
}

async function start(): Promise<{ readonly home: Home; readonly building: Building; readonly tracer: Tracer }> {
  const home = await loadHome();
  const building = buildHome(home);
  return { home, building, tracer: await startTracer(home, building, buildSolids(home, building.holes), loadFile) };
}

export async function comparePaintedWithPoints(asked: readonly (readonly [surface: string, place: Vec3])[], rays: number): Promise<Compared> {
  const { building, tracer } = await start();
  const surfaces = asked.map(([id]) => building.surfaces.find((surface) => surface.id === id)!);
  const painted = await tracer.lightSurfaces(rays);
  const found = await tracer.lightPoints(new Float32Array(asked.flatMap(([, place]) => place)), new Float32Array(surfaces.flatMap(({ frame }) => frame.normal)), rays * 4);
  tracer.dispose();
  const wanted = asked.flatMap(([, place], index) => {
    const [column, row] = lightCoordinates(surfaces[index]!, tracer.layout, place).map((share) => Math.floor(share * LIGHT_SIZE)) as [number, number];
    return [...painted.subarray((row * LIGHT_SIZE + column) * 3, (row * LIGHT_SIZE + column) * 3 + 3)];
  });
  return { wanted, found: [...found] };
}
