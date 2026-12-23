import * as THREE from 'three/webgpu';
import { texture, uv } from 'three/tsl';
import { LightMapper } from 'three/addons/lighting/LightMapper.js';
import { RayTracedRadiosity, rayTracedRadiosityIrradiance } from 'three/addons/lighting/RayTracedRadiosity.js';
import { unwrapUVs } from 'three/addons/utils/unwrapUVs.js';
import type { LightingMethod, Stage } from './method.ts';

const LIGHT_MAP_SIZE = 1024;
/** Below this many rays per texel the new light is too noisy to show. */
const SHOW_AFTER_RAYS = 64;

export interface BakeSettings {
  /** Rays per light map texel. r188's example uses 512. */
  readonly rays?: number;
  /** Rays per texel cast each frame. On the M1 Pro 2 stay under 17 ms and 8 do not. */
  readonly raysPerFrame?: number;
  /** Solve the bounces over several frames, instead of all at once as three.js does. */
  readonly spread?: boolean;
  /** Settings for the bounce solver. Defaults to three.js's own. */
  readonly solver?: { readonly cacheSamples?: number; readonly cacheSize?: number };
}

export interface BakeOptions extends BakeSettings {
  /** Surfaces that receive baked light. */
  readonly meshes: readonly THREE.Mesh[];
  /** Objects the baker must not see. */
  readonly unseen: readonly THREE.Object3D[];
}

export interface Bake {
  restart(): void;
  update(): void;
  readonly done: boolean;
}

/**
 * The same solve as three.js, one pass per frame. three.js runs all 48 inside `update()`, which
 * holds up the frame. This overrides a private method of r188, so it can break with any upgrade.
 */
class SpreadRadiosity extends RayTracedRadiosity {
  private declare readonly _cache: LightMapper;
  private declare readonly _lightMapMeshes: THREE.Mesh[];
  private pass = 0;

  _solve(): void {
    this.pass = 0;
    this._cache.addObjects(this._lightMapMeshes);
    this._cache.update(0);
  }

  /** Runs one pass. Returns true once the solve is complete. */
  advance(): boolean {
    // Each bounce starts over from the previous one. The passes after the last bounce accumulate.
    if (this.pass <= this.bounces) this._cache.reset();
    this._cache.update(1);
    this.pass += 1;
    return this.pass >= this.bounces + this.cacheSamples;
  }
}

/**
 * Bakes bounced light a little each frame, always the same amount. Casting more while frames are short
 * does not work, because the cost only shows up in the frame times once it has piled up.
 */
export function createBake({ renderer, scene }: Stage, options: BakeOptions): Bake {
  const { rays: totalRays = 512, raysPerFrame = 2, spread = true, solver = {} } = options;
  const group = new THREE.Group();
  scene.add(group);
  group.add(...options.meshes);
  if (!unwrapUVs(group, { resolution: LIGHT_MAP_SIZE, padding: 3 })) throw new Error('The light map is too small for the room');

  // One slot shared by every material. Swapping its texture avoids rebuilding the materials after a move.
  const slot = texture(new THREE.Texture(), uv(1));
  for (const mesh of options.meshes) (mesh.material as THREE.MeshStandardNodeMaterial).lightMapNode = slot;

  interface Work {
    readonly radiosity: RayTracedRadiosity;
    mapper?: LightMapper;
  }
  let shown: Work | undefined;
  let next: Work | undefined;
  let castRays = 0;

  const dispose = (work: Work | undefined): void => {
    work?.mapper?.dispose();
    work?.radiosity.dispose();
  };

  function show(work: Work): void {
    slot.value = work.mapper!.getTexture();
    if (shown !== work) dispose(shown);
    shown = work;
  }

  function restart(): void {
    if (next !== shown) dispose(next);
    const parents = options.unseen.map((object) => object.parent);
    for (const object of options.unseen) object.removeFromParent();
    scene.updateMatrixWorld();
    const radiosity = spread ? new SpreadRadiosity(solver) : new RayTracedRadiosity(solver);
    radiosity.update(renderer, scene);
    options.unseen.forEach((object, i) => parents[i]?.add(object));
    next = { radiosity };
    castRays = 0;
  }

  return {
    restart,
    update() {
      if (!next || castRays >= totalRays) return;
      const { radiosity } = next;
      if (!next.mapper) {
        if (radiosity instanceof SpreadRadiosity && !radiosity.advance()) return;
        radiosity.rays = raysPerFrame;
        next.mapper = new LightMapper(renderer, LIGHT_MAP_SIZE, rayTracedRadiosityIrradiance(radiosity));
        next.mapper.addObjects([...options.meshes]);
        if (!spread) show(next);
      }

      next.mapper.update(1);
      castRays += radiosity.rays;
      if (shown !== next && castRays >= SHOW_AFTER_RAYS) show(next);
    },
    get done() {
      return castRays >= totalRays;
    },
  };
}

/** Option A: bake everything, furniture included, and bake again after a move. */
export function bakeEverything(stage: Stage, settings: BakeSettings = {}): LightingMethod {
  const bake = createBake(stage, { ...settings, meshes: [...stage.meshes.values()], unseen: [stage.bulb] });
  bake.restart();
  return {
    moved: () => bake.restart(),
    update: () => bake.update(),
    render: () => void stage.renderer.render(stage.scene, stage.camera),
    get done() {
      return bake.done;
    },
  };
}
