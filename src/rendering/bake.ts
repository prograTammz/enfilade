import * as THREE from 'three/webgpu';
import { LightMapper } from 'three/addons/lighting/LightMapper.js';
import { RayTracedRadiosity, rayTracedRadiosityIrradiance } from 'three/addons/lighting/RayTracedRadiosity.js';
import type { Building } from '../home-builder/build-home.ts';
import { buildLightSeal, type Block } from '../home-builder/shadow-shape.ts';
import { facesOf, layOutLight, LIGHT_SIZE } from '../home-builder/light-layout.ts';
import { OWN_MATERIALS, type Home } from '../scene-contract/home.ts';
import type { LoadFile } from './pictures.ts';
import { buildMeshes } from './meshes.ts';
import { lightWithSky } from './sky.ts';
import { smoothLight } from './smooth.ts';
import { createSunlight } from './sun.ts';

export const DAYLIGHT = 'daylight';

const RAYS_AT_ONCE = 8;
const STEPS_AT_ONCE = 8;
const CHANNELS = 4;

export interface Tracer {
  lightSurfaces(rays: number, tell?: (done: number) => void): Promise<Float32Array>;
  dispose(): void;
}

function createPlainMaterials(home: Home): (id: string) => THREE.MeshStandardNodeMaterial {
  const materials = new Map([...OWN_MATERIALS, ...home.materials].map(({ id, colour }) => [id, new THREE.MeshStandardNodeMaterial({ color: colour, metalness: 0 })]));
  return (id) => materials.get(id)!;
}

function buildSeal(home: Home, blocks: readonly Block[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buildLightSeal(home, blocks).flat(), 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: 0x000000 }));
}

async function trace(renderer: THREE.WebGPURenderer, mapper: LightMapper, rays: number, tell: (done: number) => void): Promise<Float32Array> {
  const { device } = renderer.backend as unknown as { device: GPUDevice };
  const steps = Math.ceil(rays / RAYS_AT_ONCE);
  for (let done = 0; done < steps; done += STEPS_AT_ONCE) {
    mapper.update(Math.min(STEPS_AT_ONCE, steps - done));
    await device.queue.onSubmittedWorkDone();
    tell(Math.min((done + STEPS_AT_ONCE) / steps, 1));
  }
  const halves = (await renderer.readRenderTargetPixelsAsync(mapper.texture.renderTarget!, 0, 0, mapper.size, mapper.size)) as Uint16Array;
  mapper.dispose();
  return Float32Array.from({ length: (halves.length / CHANNELS) * 3 }, (_, index) => THREE.DataUtils.fromHalfFloat(halves[Math.floor(index / 3) * CHANNELS + (index % 3)]!));
}

export async function startTracer(home: Home, building: Building, blocks: readonly Block[], load: LoadFile): Promise<Tracer> {
  const renderer = new THREE.WebGPURenderer();
  await renderer.init();
  const { device } = renderer.backend as { device?: GPUDevice };
  if (!device) throw new Error('Baking light needs WebGPU and a graphics chip.');
  const scene = new THREE.Scene();
  const layout = layOutLight(facesOf(building), LIGHT_SIZE);
  const findMaterial = createPlainMaterials(home);
  const meshes = buildMeshes(building.surfaces, layout, findMaterial);
  const [open, shut] = [true, false].map((opens) => buildMeshes(building.leaves.filter((_, index) => building.swings[index]!.opens === opens).flatMap(({ front, back }) => [front, back]), layout, findMaterial)) as [readonly THREE.Mesh[], readonly THREE.Mesh[]];
  const sun = createSunlight(home.sun, home.rooms);
  scene.add(...meshes, ...shut, buildSeal(home, blocks), sun, sun.target);
  await lightWithSky(scene, home.sky, home.sun, load);

  const radiosity = new RayTracedRadiosity({ rays: RAYS_AT_ONCE, cacheSize: LIGHT_SIZE });
  radiosity.update(renderer, scene);
  await device.queue.onSubmittedWorkDone();
  const lightAt = rayTracedRadiosityIrradiance(radiosity);
  return {
    async lightSurfaces(rays, tell = () => {}) {
      const mapper = new LightMapper(renderer, LIGHT_SIZE, lightAt);
      mapper.addObjects([...meshes, ...shut, ...open]);
      return smoothLight(await trace(renderer, mapper, rays, tell), layout);
    },
    dispose() {
      radiosity.dispose();
      renderer.dispose();
    },
  };
}
