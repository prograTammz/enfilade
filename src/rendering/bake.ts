import * as THREE from 'three/webgpu';
import { ivec2, screenCoordinate, textureLoad } from 'three/tsl';
import { LightMapper } from 'three/addons/lighting/LightMapper.js';
import { RayTracedRadiosity, rayTracedRadiosityIrradiance } from 'three/addons/lighting/RayTracedRadiosity.js';
import type { Building } from '../home-builder/build-home.ts';
import type { Hole } from '../home-builder/openings.ts';
import type { Surface, Vec3 } from '../home-builder/surface.ts';
import { buildLightSeal, type Block } from '../home-builder/shadow-shape.ts';
import { facesOf, layOutLight, LIGHT_SIZE, type LightLayout } from '../home-builder/light-layout.ts';
import { OWN_MATERIALS, type Home } from '../scene-contract/home.ts';
import type { Daytime } from '../scene-contract/lamps.ts';
import { BUILDING_SHARE, buildBlockers, shrinkPlaces } from './light-blockers.ts';
import type { Glow } from './glow.ts';
import { buildGlows, darkenNear } from './glow-meshes.ts';
import type { LightShape } from './light-patches.ts';
import type { LoadFile } from './pictures.ts';
import { buildMeshes } from './meshes.ts';
import { lightWithSky } from './sky.ts';
import { fillBuried, smoothLight } from './smooth.ts';
import { createSunlight } from './sun.ts';

const RAYS_AT_ONCE = 8;
const STEPS_AT_ONCE = 8;
const BUSY_FOR = 400;
const CHANNELS = 4;
const TOGETHER = 4;
const COVER = 0.001;

export type Lighting = { readonly kind: 'daylight'; readonly time: Daytime; readonly through?: readonly string[] } | { readonly kind: 'lamps'; readonly glows: readonly Glow[] } | { readonly kind: 'even' };

export interface Tracer {
  readonly layout: LightLayout;
  lightSurfaces(rays: number, tell?: (done: number) => void): Promise<Float32Array>;
  lightPoints(places: Float32Array, facings: Float32Array, rays: number, isInSun?: boolean): Promise<Float32Array>;
  lightFours(places: Float32Array, facings: Float32Array, rays: number, isInSun?: boolean): Promise<Float32Array>;
  dispose(): void;
}

function createPlainMaterials(home: Home): (id: string) => THREE.MeshStandardNodeMaterial {
  const materials = new Map([...OWN_MATERIALS, ...home.materials].map(({ id, colour }) => [id, new THREE.MeshStandardNodeMaterial({ color: colour, metalness: 0 })]));
  return (id) => materials.get(id)!;
}

function buildCovers(holes: readonly Hole[], through: readonly string[]): THREE.Mesh {
  const covered = holes.filter(({ opening, beyond }) => !beyond && opening.kind !== 'door' && !through.includes(opening.id));
  const corners = covered.flatMap(({ low, high, far: [start, end] }): readonly Vec3[] => {
    const [x, z] = [(end[0] - start[0]) * COVER, (end[1] - start[1]) * COVER];
    const [a, b, c, d]: readonly Vec3[] = [[start[0] - x, low - COVER, start[1] - z], [end[0] + x, low - COVER, end[1] + z], [end[0] + x, high + COVER, end[1] + z], [start[0] - x, high + COVER, start[1] - z]];
    return [a!, b!, c!, a!, c!, d!, a!, c!, b!, a!, d!, c!];
  });
  return buildBlack(corners);
}

function buildBlack(corners: readonly Vec3[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: 0x000000 }));
}

function createEvenSky(): THREE.DataTexture {
  const sky = new THREE.DataTexture(new Float32Array(8 * CHANNELS).fill(1), 4, 2, THREE.RGBAFormat, THREE.FloatType);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.needsUpdate = true;
  return sky;
}

async function trace(renderer: THREE.WebGPURenderer, mapper: LightMapper, rays: number, tell: (done: number) => void): Promise<Float32Array> {
  const { device } = renderer.backend as unknown as { device: GPUDevice };
  const steps = Math.ceil(rays / RAYS_AT_ONCE);
  let atOnce = 1;
  for (let done = 0; done < steps; ) {
    const [start, taken] = [performance.now(), Math.min(atOnce, steps - done)];
    mapper.update(taken);
    await device.queue.onSubmittedWorkDone();
    done += taken;
    atOnce = Math.min(Math.max(Math.floor((taken * BUSY_FOR) / (performance.now() - start)), 1), STEPS_AT_ONCE);
    tell(done / steps);
  }
  const halves = (await renderer.readRenderTargetPixelsAsync(mapper.texture.renderTarget!, 0, 0, mapper.size, mapper.size)) as Uint16Array;
  mapper.dispose();
  return Float32Array.from({ length: (halves.length / CHANNELS) * 3 }, (_, index) => THREE.DataUtils.fromHalfFloat(halves[Math.floor(index / 3) * CHANNELS + (index % 3)]!));
}

function createTable(numbers: Float32Array, side: number, texelOf: (point: number) => number): THREE.DataTexture {
  const cells = new Float32Array(side * side * CHANNELS);
  for (let index = 0; index < numbers.length; index += 1) cells[texelOf(Math.floor(index / 3)) * CHANNELS + (index % 3)] = numbers[index]!;
  const table = new THREE.DataTexture(cells, side, side, THREE.RGBAFormat, THREE.FloatType);
  table.needsUpdate = true;
  return table;
}

export async function startTracer(home: Home, building: Building, blocks: readonly Block[], load: LoadFile, furniture: readonly LightShape[], lighting: Lighting): Promise<Tracer> {
  const renderer = new THREE.WebGPURenderer();
  await renderer.init();
  const { device } = renderer.backend as { device?: GPUDevice };
  if (!device) throw new Error('Baking light needs WebGPU and a graphics chip.');
  const scene = new THREE.Scene();
  const layout = layOutLight(facesOf(building), LIGHT_SIZE);
  const findMaterial = createPlainMaterials(home);
  const isEven = lighting.kind === 'even';
  const isUnseen = ({ part }: Surface): boolean => isEven && part === 'ceiling';
  const leavesThat = (opens: boolean): readonly Surface[] => building.leaves.filter((_, index) => building.swings[index]!.opens === opens).flatMap(({ front, back }) => [front, back]);
  const [seen, shut, open] = [building.surfaces.filter((surface) => !isUnseen(surface)), leavesThat(false), leavesThat(true)];
  const roughLayout = layOutLight(facesOf(building), LIGHT_SIZE * BUILDING_SHARE);
  const inRooms = (surfaces: readonly Surface[]): readonly THREE.Mesh[] => buildMeshes(surfaces, roughLayout, findMaterial).map(shrinkPlaces);
  scene.add(...inRooms([...seen, ...shut]), ...buildBlockers(lighting.kind === 'lamps' ? darkenNear(furniture, lighting.glows) : furniture, LIGHT_SIZE), buildBlack(buildLightSeal(home, blocks, !isEven)));
  if (lighting.kind === 'even') {
    scene.add(...inRooms(open), buildCovers(building.holes, []));
    scene.background = createEvenSky();
  } else if (lighting.kind === 'lamps') {
    scene.add(...buildGlows(lighting.glows));
  } else {
    const { time, through } = lighting;
    if (time.sun) {
      const sun = createSunlight(time.sun, home.rooms);
      scene.add(sun, sun.target);
    }
    if (through) scene.add(buildCovers(building.holes, through));
    await lightWithSky(scene, time, load);
  }

  const radiosity = new RayTracedRadiosity({ rays: RAYS_AT_ONCE, cacheSize: LIGHT_SIZE });
  radiosity.update(renderer, scene);
  await device.queue.onSubmittedWorkDone();
  const [lightAt, lightInSunAt] = [rayTracedRadiosityIrradiance(radiosity), rayTracedRadiosityIrradiance(radiosity, { analyticLights: true })];
  const lightFours: Tracer['lightFours'] = async (places, facings, rays, isInSun = false) => {
    const side = Math.ceil(Math.sqrt(places.length / 3 / TOGETHER)) * 2;
    const texelOf = (point: number): number => {
      const [four, own] = [Math.floor(point / TOGETHER), point % TOGETHER];
      return (Math.floor(four / (side / 2)) * 2 + Math.floor(own / 2)) * side + (four % (side / 2)) * 2 + (own % 2);
    };
    const [placeTable, facingTable] = [createTable(places, side, texelOf), createTable(facings, side, texelOf)];
    const cell = ivec2(screenCoordinate.xy);
    const mapper = new LightMapper(renderer, side, () => (isInSun ? lightInSunAt : lightAt)(textureLoad(placeTable, cell).xyz, textureLoad(facingTable, cell).xyz));
    const sheet = new THREE.PlaneGeometry();
    sheet.setAttribute('uv1', sheet.getAttribute('uv'));
    mapper.addObjects([new THREE.Mesh(sheet, new THREE.NodeMaterial())]);
    const texels = await trace(renderer, mapper, rays, () => {});
    [placeTable, facingTable].forEach((table) => table.dispose());
    return places.map((_, index) => texels[texelOf(Math.floor(index / 3)) * 3 + (index % 3)]!);
  };
  return {
    layout,
    async lightSurfaces(rays, tell = () => {}) {
      const mapper = new LightMapper(renderer, LIGHT_SIZE, lightAt);
      mapper.addObjects([...buildMeshes(facesOf(building), layout, findMaterial)]);
      return fillBuried(smoothLight(await trace(renderer, mapper, rays, tell), layout), layout);
    },
    async lightPoints(places, facings, rays, isInSun) {
      const repeat = (values: Float32Array): Float32Array => Float32Array.from({ length: values.length * TOGETHER }, (_, index) => values[Math.floor(index / 3 / TOGETHER) * 3 + (index % 3)]!);
      const four = await lightFours(repeat(places), repeat(facings), rays / TOGETHER, isInSun);
      return places.map((_, index) => {
        const first = Math.floor(index / 3) * TOGETHER;
        return Array.from({ length: TOGETHER }, (_, one) => four[(first + one) * 3 + (index % 3)]!).reduce((sum, light) => sum + light, 0) / TOGETHER;
      });
    },
    lightFours,
    dispose() {
      radiosity.dispose();
      renderer.dispose();
    },
  };
}
