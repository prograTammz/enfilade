import * as THREE from 'three/webgpu';
import { int, ivec2, screenCoordinate, textureLoad, vec4 } from 'three/tsl';
import { buildHome, type Building } from '../../src/home-builder/build-home.ts';
import { LIGHT_SIZE, lightCoordinates } from '../../src/home-builder/light-layout.ts';
import type { Vec3 } from '../../src/home-builder/surface.ts';
import { loadFile, loadHome } from '../../src/page/load.ts';
import { buildSolids } from '../../src/physics/solids.ts';
import { startTracer, type Lighting, type Tracer } from '../../src/rendering/bake.ts';
import { listShapes } from '../../src/rendering/furniture-shapes.ts';
import { listGlows } from '../../src/rendering/glow-meshes.ts';
import { layOutItemLight, lightItems } from '../../src/rendering/item-light.ts';
import { unpackColour } from '../../src/rendering/light-file.ts';
import type { LightShape } from '../../src/rendering/light-patches.ts';
import { findPlace, openPieces } from '../../src/rendering/pieces.ts';
import { bakeProbes, createProbeLights } from '../../src/rendering/probe-light.ts';
import { layOutProbes } from '../../src/rendering/probes.ts';
import { loadFurniture } from '../../src/runtime/load-furniture.ts';
import { chooseTime } from '../../src/scene-contract/lamps.ts';
import type { Home } from '../../src/scene-contract/home.ts';

export interface Compared {
  readonly wanted: readonly number[];
  readonly found: readonly number[];
}

async function start(shapes: readonly LightShape[] = [], findLighting: (home: Home) => Lighting = (home) => ({ kind: 'daylight', time: chooseTime(home) })): Promise<{ readonly home: Home; readonly building: Building; readonly tracer: Tracer }> {
  const home = await loadHome();
  const building = buildHome(home);
  return { home, building, tracer: await startTracer(home, building, buildSolids(home, building.holes), loadFile, shapes, findLighting(home)) };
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
  const light = createProbeLights(layout, [await bakeProbes(tracer, layout, rays)])[0]!;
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

export async function lightFromLamps(spots: readonly Pick<Spot, 'place' | 'facing'>[], rays: number): Promise<readonly number[]> {
  const home = await loadHome();
  const furniture = await loadFurniture(home, loadFile, () => {});
  const shapes = listShapes(furniture, await openPieces(furniture), home);
  const { tracer } = await start(shapes, () => ({ kind: 'lamps', glows: listGlows(home.lamps, home, furniture.placed, furniture.made) }));
  const light = await tracer.lightPoints(new Float32Array(spots.flatMap(({ place }) => place)), new Float32Array(spots.flatMap(({ facing }) => facing)), rays);
  tracer.dispose();
  return spots.map((_, index) => light[index * 3 + 1]!);
}

export interface ItemSpot {
  readonly place: Vec3;
  readonly facing: Vec3;
  readonly wanted: number;
  readonly found: number;
}

const vectorAt = (values: Float32Array, index: number): Vec3 => [values[index * 3]!, values[index * 3 + 1]!, values[index * 3 + 2]!];

export async function compareItemWithPoints(rays: number): Promise<readonly ItemSpot[]> {
  const furniture = await loadFurniture(await loadHome(), loadFile, () => {});
  const piecesOf = await openPieces(furniture);
  const { tracer } = await start(listShapes(furniture, piecesOf, await loadHome()));
  const layout = layOutItemLight(furniture.placed, piecesOf);
  const texels = await lightItems(tracer, furniture.placed, piecesOf, layout, rays);
  const [places, facings, found]: [number[], number[], number[]] = [[], [], []];
  const point = new THREE.Vector3();
  for (const one of furniture.placed) {
    piecesOf(one).forEach(({ geometry, place }, index) => {
      const world = findPlace(one).multiply(place);
      const turn = new THREE.Matrix3().getNormalMatrix(world);
      const [position, normal, corners] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.getIndex()!.array];
      const middleOf = (attribute: typeof position, first: number, move: (corner: THREE.Vector3) => THREE.Vector3): Vec3 =>
        [0, 1, 2].map((step) => move(point.fromBufferAttribute(attribute, corners[first + step]!)).toArray()).reduce((sum, corner) => [sum[0] + corner[0] / 3, sum[1] + corner[1] / 3, sum[2] + corner[2] / 3], [0, 0, 0]);
      for (let first = 0; first < corners.length; first += 3) {
        places.push(...middleOf(position, first, (corner) => corner.applyMatrix4(world)));
        facings.push(...middleOf(normal, first, (corner) => corner.applyNormalMatrix(turn)));
        found.push([0, 1, 2].reduce((sum, step) => sum + unpackColour(texels[layout.starts.get(one.item.id)![index]! + corners[first + step]!]!)[1] / 3, 0));
      }
    });
  }
  const [allPlaces, allFacings] = [Float32Array.from(places), Float32Array.from(facings)];
  const wanted = await tracer.lightPoints(allPlaces, allFacings, 4096);
  tracer.dispose();
  return found.map((light, spot) => ({ place: vectorAt(allPlaces, spot), facing: vectorAt(allFacings, spot), wanted: wanted[spot * 3 + 1]!, found: light }));
}
