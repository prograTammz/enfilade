import * as THREE from 'three/webgpu';
import {
  builtinIndirectDiffuseContext,
  mrt,
  normalView,
  packNormalToRGB,
  pass,
  sample,
  screenUV,
  unpackRGBToNormal,
  vec4,
  velocity,
} from 'three/tsl';
import { vxgi } from 'three/addons/lighting/vxgi/VXGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { WINDOW } from '../room/room.ts';
import { SKY_COLOUR, type LightingMethod, type Stage } from './method.ts';

/** Voxels along the 8 m side: about 6 cm each, so a 12 cm wall is two voxels thick. */
const RESOLUTION = 128;
const ONLY_VOXELS = 1;
const ONLY_CAMERA = 2;
/** The picture blends over many frames, so give it time before calling it finished. */
const BLEND_FRAMES = 60;

/** Option C: no bake. Bounced light is traced through a voxel copy of the room, following r188's webgpu_vxgi example. */
export function liveVoxels({ renderer, scene, camera, bulb }: Stage): LightingMethod {
  // The voxels know nothing about the sky, so a glowing panel in the window opening stands in for it.
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(WINDOW.toX - WINDOW.fromX, WINDOW.top - WINDOW.bottom),
    new THREE.MeshStandardNodeMaterial({ color: 0x000000, emissive: SKY_COLOUR }),
  );
  sky.position.set((WINDOW.fromX + WINDOW.toX) / 2, (WINDOW.bottom + WINDOW.top) / 2, -0.25);
  sky.layers.set(ONLY_VOXELS);
  scene.add(sky);
  bulb.layers.set(ONLY_CAMERA);
  camera.layers.enable(ONLY_CAMERA);

  // The renderer's own antialiasing is off in both passes, because blending frames does that job here.
  const surfaces = pass(scene, camera, { type: THREE.UnsignedByteType, samples: 0 });
  surfaces.transparent = false;
  surfaces.setMRT(mrt({ output: packNormalToRGB(normalView), velocity }));
  const velocityTexture = surfaces.getTexture('velocity');
  velocityTexture.type = THREE.HalfFloatType;
  velocityTexture.format = THREE.RGFormat;
  const depth = surfaces.getTextureNode('depth');
  const normals = sample((at) => unpackRGBToNormal(surfaces.getTextureNode().sample(at)));

  const bounced = vxgi(depth, normals, scene, camera, RESOLUTION);
  bounced.volume.layers.enable(ONLY_VOXELS);
  bounced.bounces = 2;
  bounced.directionalRadiance = true;

  const lit = pass(scene, camera, { samples: 0 });
  lit.contextNode = builtinIndirectDiffuseContext(
    vec4(bounced.getGINode().sample(screenUV).rgb, bounced.getAONode().sample(screenUV).r.oneMinus()),
  );
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = traa(lit, depth, surfaces.getTextureNode('velocity'), camera);

  let framesSinceMove = 0;
  return {
    moved() {
      framesSinceMove = 0;
      bounced.needsUpdate = true;
    },
    update() {
      framesSinceMove += 1;
      // The first pass may have used the old shadows, so light the voxels once more.
      if (framesSinceMove === 2) bounced.lightingNeedsUpdate = true;
    },
    render: () => pipeline.render(),
    get done() {
      return framesSinceMove > BLEND_FRAMES;
    },
  };
}
