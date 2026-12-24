import * as THREE from 'three/webgpu';
import { builtinAOContext, builtinIndirectSpecularContext, float, materialColor, metalness, mrt, normalView, packNormalToOctahedral, pass, roughness, rtt, sample, screenUV, unpackOctahedralToNormal, vec2, vec3, vec4, velocity, velocityViewZ } from 'three/tsl';
import { LightMapper } from 'three/addons/lighting/LightMapper.js';
import { RayTracedRadiosity, rayTracedRadiosityIrradiance } from 'three/addons/lighting/RayTracedRadiosity.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { GutterFillGenerator } from 'three/addons/utils/GutterFillGenerator.js';
import { SeamStitchGenerator } from 'three/addons/utils/SeamStitchGenerator.js';
import { unwrapUVs } from 'three/addons/utils/unwrapUVs.js';
import { LAMP, loadScene, model, night, ROOM, run, towardsSun } from '../shared/scene.ts';

const LIGHT_MAP = 2048;
const SAMPLES = 64;

const renderer = new THREE.WebGPURenderer({ antialias: false, requiredLimits: { maxStorageBufferBindingSize: 512 * 1024 * 1024 } });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = night ? 26 : 0.6;
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
await renderer.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 100);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { models, times } = await loadScene();
const time = times.find(({ id }) => (id === 'night') === night)!;

const names = [...new Set(models.map((one) => one.model))];
const [room, ...opened] = await Promise.all([ROOM, ...names.map(model)].map((url) => loader.loadAsync(url)));
const still = new THREE.Group().add(room!.scene);
for (const one of models) {
  const copy = new THREE.Group().add(opened[names.indexOf(one.model)]!.scene.clone(true));
  copy.applyMatrix4(new THREE.Matrix4().fromArray([...one.matrix]));
  still.add(copy);
}
scene.add(still);
scene.updateMatrixWorld(true);

const clear: THREE.Mesh[] = [];
const solid: THREE.Mesh[] = [];
const shell: THREE.Mesh[] = [];
still.traverse((part) => {
  if (!(part instanceof THREE.Mesh)) return;
  const material = part.material as THREE.MeshStandardMaterial;
  if (part.parent!.name.startsWith('outside') || part.name.startsWith('outside')) {
    shell.push(part);
    part.castShadow = true;
    part.material = Object.assign((part.material as THREE.MeshStandardMaterial).clone(), { shadowSide: THREE.DoubleSide });
    return;
  }
  (material.transparent ? clear : solid).push(part);
  part.castShadow = !material.transparent;
  part.receiveShadow = true;
  for (const picture of [material.map, material.normalMap, material.roughnessMap]) if (picture) picture.anisotropy = 8;
});

if (time.sky) {
  const sky = await new THREE.TextureLoader().loadAsync(`/home/${time.sky.picture}`);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky;
  scene.backgroundIntensity = 1.6;
  scene.backgroundRotation.y = ((time.sky.sunAt - time.sun!.compass) / 360 - 0.25) * Math.PI * 2;
}
if (time.sun) {
  const sun = new THREE.DirectionalLight(new THREE.Color(0.73, 0.67, 0.41), 20);
  sun.position.set(...towardsSun(time.sun)).multiplyScalar(20).add(new THREE.Vector3(3.6, 1, 2.7));
  sun.target.position.set(3.6, 1, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 40 });
  scene.add(sun, sun.target);
}
if (night) {
  const bulb = new THREE.PointLight(new THREE.Color().setRGB(1, 0.62, 0.3), 0.064);
  bulb.position.set(...LAMP);
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(1024, 1024);
  bulb.shadow.normalBias = 0.02;
  scene.add(bulb);
  for (const part of solid) {
    if (!part.name.startsWith('floor-lamp')) continue;
    part.castShadow = false;
    if (!part.name.includes('shade')) continue;
    part.material = Object.assign((part.material as THREE.MeshStandardMaterial).clone(), { emissive: new THREE.Color(1, 0.62, 0.3), emissiveIntensity: 0.12 });
  }
}

for (const part of shell) scene.attach(part);
for (const part of clear) part.visible = false;
const began = performance.now();
const outcome = unwrapUVs(still, { resolution: LIGHT_MAP, padding: 3 });
if (!outcome) throw new Error('The light map is too small for this room.');
const radiosity = new RayTracedRadiosity({ cacheSize: 1024 });
radiosity.update(renderer, scene);
const mapper = new LightMapper(renderer, LIGHT_MAP, rayTracedRadiosityIrradiance(radiosity));
mapper.addObjects(solid);
for (let done = 0; done < SAMPLES; done += 1) {
  mapper.update(1);
  await (renderer.backend as unknown as { readonly device: GPUDevice }).device.queue.onSubmittedWorkDone();
}
document.documentElement.dataset['bake'] = String(Math.round(performance.now() - began));
const stitch = new SeamStitchGenerator(renderer);
stitch.setGeometry(still);
const lightMap = new GutterFillGenerator(renderer).generate(stitch.generate(mapper.texture).texture).texture;
for (const part of solid) part.material = Object.assign((part.material as THREE.MeshStandardMaterial).clone(), { lightMap });
const around = new THREE.PMREMGenerator(renderer).fromScene(scene, 0, 0.05, 100, { position: new THREE.Vector3(3.6, 1.4, 2.7) }).texture;
for (const part of solid) if ((part.material as THREE.MeshStandardMaterial).metalness > 0.5) (part.material as THREE.MeshStandardMaterial).envMap = around;
for (const part of clear) {
  const plain = part.material as THREE.MeshStandardMaterial;
  plain.envMap = around;
  if (plain.name.includes('sheer')) {
    const sheer = new THREE.MeshSSSNodeMaterial({ color: plain.color, map: plain.map, normalMap: plain.normalMap, roughness: plain.roughness, opacity: plain.opacity, transparent: true, side: THREE.DoubleSide, envMap: around });
    sheer.thicknessColorNode = materialColor;
    sheer.thicknessAmbientNode = float(0.35);
    part.material = sheer;
  }
  part.visible = true;
}

const prePass = pass(scene, camera);
prePass.setMRT(mrt({ output: packNormalToOctahedral(normalView), surface: vec2(metalness, roughness), velocity: vec3(velocity, velocityViewZ) }));
const [depth, packed, surface, moved] = [prePass.getTextureNode('depth'), prePass.getTextureNode('output'), prePass.getTextureNode('surface'), prePass.getTextureNode('velocity')];
const beauty = pass(scene, camera);
const normals = sample((place) => unpackOctahedralToNormal(packed.sample(place).xy));
const mirrored = ssr(rtt(reprojectedBeauty(beauty, prePass)), depth, normals, { camera, metalnessNode: surface.x, roughnessNode: surface.y, reflectNonMetals: true, binaryRefine: true });
const shade = ao(depth, normals, camera);
shade.resolutionScale = 0.5;
beauty.contextNode = builtinIndirectSpecularContext(mirrored, builtinAOContext(shade.getTextureNode().sample(screenUV).r));
const pipeline = new THREE.RenderPipeline(renderer);
const balance = night ? vec3(1, 1, 1.15) : vec3(1, 1, 1.25);
pipeline.outputNode = traa(beauty.getTextureNode(), depth, moved, camera).mul(vec4(balance, 1));

run((_seconds, [from, at]) => {
  camera.position.set(...from);
  camera.lookAt(...at);
  pipeline.render();
});
