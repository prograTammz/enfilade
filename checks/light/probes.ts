import type * as THREE from 'three/webgpu';
import { lights } from 'three/tsl';
import { LightProbeGrid } from 'three/addons/lighting/LightProbeGrid.js';
import { SOLIDS } from '../room/room.ts';
import { createBake } from './bake.ts';
import type { LightingMethod, Stage } from './method.ts';

/** Option B: bake the building once. Furniture reads its bounced light from probes, and moves freely. */
export function bakeBuildingOnly(stage: Stage): LightingMethod {
  const meshesOf = (kind: 'building' | 'furniture'): THREE.Mesh[] =>
    SOLIDS.filter((solid) => solid.kind === kind).map((solid) => stage.meshes.get(solid.id)!);
  const furniture = meshesOf('furniture');

  const bake = createBake(stage, { meshes: meshesOf('building'), unseen: [stage.bulb, ...furniture] });
  bake.restart();

  // One probe about every half metre, over both rooms.
  const probes = new LightProbeGrid(8, 2.7, 4, 16, 6, 8);
  probes.position.set(4, 1.35, 2);
  // Only furniture gets the probes. The building already has this light in its light map.
  for (const mesh of furniture) {
    (mesh.material as THREE.MeshStandardNodeMaterial).lightsNode = lights([stage.sun, stage.lamp, probes]);
  }
  let probed = false;

  return {
    moved: () => {},
    update() {
      if (!bake.done) return bake.update();
      if (probed) return;
      for (const mesh of furniture) mesh.visible = false;
      probes.bake(stage.renderer, stage.scene);
      for (const mesh of furniture) mesh.visible = true;
      probed = true;
    },
    render: () => void stage.renderer.render(stage.scene, stage.camera),
    get done() {
      return probed;
    },
  };
}
