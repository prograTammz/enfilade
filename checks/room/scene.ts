import * as THREE from 'three/webgpu';
import { LAMP_LIGHT, SOLIDS, SUN_DIRECTION } from './room.ts';

export interface RoomScene {
  readonly scene: THREE.Scene;
  /** One mesh per solid, found by the solid's id. */
  readonly meshes: ReadonlyMap<string, THREE.Mesh>;
  readonly sun: THREE.DirectionalLight;
  readonly lamp: THREE.PointLight;
  /** The glowing ball around the lamp's light. Bakers have to ignore it, or it blocks the lamp. */
  readonly bulb: THREE.Mesh;
}

/** The room under direct light only: sun through the window, and the lamp. Nothing bounces. */
export function createRoomScene(): RoomScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfd9ee);

  const meshes = new Map<string, THREE.Mesh>();
  for (const solid of SOLIDS) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(...solid.size),
      // Cast shadows from the side facing the light. The default is the far side, which puts the ceiling's
      // shadow exactly where the walls begin and lets a line of sun through.
      new THREE.MeshStandardNodeMaterial({ color: solid.colour, roughness: 0.8, shadowSide: THREE.FrontSide }),
    );
    mesh.name = solid.id;
    mesh.position.set(...solid.centre);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.set(solid.id, mesh);
  }

  const sun = new THREE.DirectionalLight(0xfff1dc, 6);
  const target = new THREE.Vector3(4, 0, 2);
  sun.target.position.copy(target);
  sun.position.copy(target).addScaledVector(new THREE.Vector3(...SUN_DIRECTION).normalize(), -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 24 });
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const lamp = new THREE.PointLight(0xffc98a, 12);
  lamp.position.set(...LAMP_LIGHT);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.normalBias = 0.02;
  scene.add(lamp);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), new THREE.MeshBasicNodeMaterial({ color: 0xffe2b8 }));
  bulb.position.copy(lamp.position);
  scene.add(bulb);

  return { scene, meshes, sun, lamp, bulb };
}
