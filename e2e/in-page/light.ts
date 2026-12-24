import * as THREE from 'three/webgpu';
import { int, ivec2, screenCoordinate, textureLoad, vec4 } from 'three/tsl';
import { buildHome, type Building } from '../../src/home-builder/build-home.ts';
import { LIGHT_SIZE, lightCoordinates } from '../../src/home-builder/light-layout.ts';
import type { Vec3 } from '../../src/home-builder/surface.ts';
import { loadFile, loadHome } from '../../src/page/load.ts';
import { buildSolids } from '../../src/physics/solids.ts';
import { startTracer, type Tracer } from '../../src/rendering/bake.ts';
import { bakeProbes, createProbeLight } from '../../src/rendering/probe-light.ts';
import { layOutProbes } from '../../src/rendering/probes.ts';
import type { Home } from '../../src/scene-contract/home.ts';

export interface Compared {
  readonly wanted: readonly number[];
  readonly found: readonly number[];
}

async function start(): Promise<{ readonly home: Home; readonly building: Building; readonly tracer: Tracer }> {
  const home = await loadHome();
  const building = buildHome(home);
  return { home, building, tracer: await startTracer(home, building, buildSolids(home, building.holes), loadFile, []) };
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

export interface Spot {
  readonly room: string;
  readonly place: Vec3;
  readonly facing: Vec3;
}

export async function compareProbesWithPoints(spots: readonly Spot[], rays: number): Promise<Compared> {
  const { home, tracer } = await start();
  const layout = layOutProbes(home.rooms);
  const light = createProbeLight(layout, await bakeProbes(tracer, layout, rays));
  const wanted = await tracer.lightPoints(new Float32Array(spots.flatMap(({ place }) => place)), new Float32Array(spots.flatMap(({ facing }) => facing)), 16384);
  tracer.dispose();

  const createTable = (numbers: readonly number[]) => {
    const table = new THREE.DataTexture(new Float32Array(numbers), spots.length, 1, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    return textureLoad(table, ivec2(screenCoordinate.xy));
  };
  const places = createTable(spots.flatMap(({ room, place }) => [...place, light.numberOf(room)]));
  const facings = createTable(spots.flatMap(({ facing }) => [...facing, 0]));
  const renderer = new THREE.WebGPURenderer();
  await renderer.init();
  const target = new THREE.RenderTarget(spots.length, 1, { type: THREE.FloatType, depthBuffer: false });
  const material = new THREE.NodeMaterial();
  material.fragmentNode = vec4(light.lightAt(int(places.w.add(0.5)), places.xyz, facings.xyz), 1);
  renderer.setRenderTarget(target);
  new THREE.QuadMesh(material).render(renderer);
  const seen = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, spots.length, 1)) as Float32Array;
  renderer.dispose();
  return { wanted: [...wanted], found: spots.flatMap((_, index) => [...seen.subarray(index * 4, index * 4 + 3)]) };
}
