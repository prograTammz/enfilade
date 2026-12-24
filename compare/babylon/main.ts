import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { LAMP, loadScene, model, night, ROOM, run, towardsSun } from '../shared/scene.ts';

const MIDDLE = new B.Vector3(3.6, 1.35, 2.7);
const INSIDE = new B.Vector3(7.2, 2.7, 5.4);
const BOUNCES = 3;
const BALANCE = new B.Color3(1, 1, 1.25);

Object.assign(globalThis, { MeshoptDecoder });
B.MeshoptCompression.Configuration.decoder.url = 'data:text/javascript,';
const canvas = document.body.appendChild(document.createElement('canvas'));
const engine = new B.WebGPUEngine(canvas, { antialias: false, adaptToDeviceRatio: true });
await engine.initAsync();
const scene = new B.Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new B.Color4(0, 0, 0, 1);
const camera = new B.FreeCamera('eye', MIDDLE.clone(), scene);
camera.fov = (62 * Math.PI) / 180;
camera.minZ = 0.05;
camera.maxZ = 100;

const { models, times } = await loadScene();
const time = times.find(({ id }) => (id === 'night') === night)!;
const names = [...new Set(models.map((one) => one.model))];
const [room, ...opened] = await Promise.all([ROOM, ...names.map(model)].map((url) => B.LoadAssetContainerAsync(url, scene)));
room!.addAllToScene();
for (const one of models) {
  const place = new B.TransformNode(one.name, scene);
  B.Matrix.FromArray([...one.matrix]).decomposeToTransformNode(place);
  for (const root of opened[names.indexOf(one.model)]!.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true }).rootNodes) root.parent = place;
}
const meshes = scene.meshes.filter((mesh) => mesh.getTotalVertices() > 0);
const materialOf = (mesh: B.AbstractMesh): B.PBRMaterial => mesh.material as B.PBRMaterial;
const isClear = (mesh: B.AbstractMesh): boolean => (materialOf(mesh).transparencyMode ?? 0) >= B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
const solid = meshes.filter((mesh) => !isClear(mesh));
for (const mesh of meshes) mesh.receiveShadows = true;
for (const mesh of solid.filter(({ name }) => /^(wall|ceiling|outside)/.test(name))) {
  const both = materialOf(mesh).clone('seen from both sides');
  both.backFaceCulling = false;
  mesh.material = both;
}
for (const material of new Set(meshes.map(materialOf))) {
  if (!material.name.includes('sheer')) continue;
  material.subSurface.isTranslucencyEnabled = true;
  material.subSurface.translucencyIntensity = 0.9;
}

const draw = (): void => {
  engine.beginFrame();
  scene.render();
  engine.endFrame();
};
const seen = [...meshes];
if (time.sky) {
  const sky = B.MeshBuilder.CreateSphere('sky', { diameter: 90, segments: 48, sideOrientation: B.Mesh.BACKSIDE }, scene);
  const picture = new B.Texture(`/home/${time.sky.picture}`, scene, { noMipmap: true, invertY: false });
  picture.uScale = -1;
  picture.uOffset = 0.25 + (time.sky.sunAt - time.sun!.compass) / 360;
  const look = new B.PBRMaterial('sky', scene);
  look.unlit = true;
  look.albedoTexture = picture;
  look.albedoColor = new B.Color3(1.6 * BALANCE.r, 1.6, 1.6 * BALANCE.b);
  sky.material = look;
  seen.push(sky);
}

const casters = solid.filter((mesh) => !night || !mesh.name.startsWith('floor-lamp'));
let generator: B.ShadowGenerator | null = null;
if (time.sun) {
  const [x, y, z] = towardsSun(time.sun);
  const sun = new B.DirectionalLight('sun', new B.Vector3(-x, -y, -z), scene);
  sun.position = new B.Vector3(x, y, z).scale(20).add(MIDDLE);
  sun.diffuse = sun.specular = new B.Color3(0.73 * BALANCE.r, 0.67, 0.41 * BALANCE.b);
  sun.intensity = 20;
  sun.shadowMinZ = 5;
  sun.shadowMaxZ = 35;
  generator = new B.ShadowGenerator(4096, sun);
  generator.useContactHardeningShadow = true;
  generator.contactHardeningLightSizeUVRatio = 0.02;
  generator.bias = 0.0006;
  generator.normalBias = 0.01;
} else {
  const bulb = new B.PointLight('bulb', new B.Vector3(...LAMP), scene);
  bulb.diffuse = bulb.specular = new B.Color3(1, 0.62, 0.3);
  bulb.intensity = 0.064;
  generator = new B.ShadowGenerator(1024, bulb);
  generator.usePoissonSampling = true;
  generator.bias = 0.004;
  generator.normalBias = 0.03;
  bulb.shadowMinZ = 0.05;
  bulb.shadowMaxZ = 10;
  for (const mesh of solid.filter(({ name }) => name.includes('shade'))) {
    const lit = materialOf(mesh).clone('lit shade');
    lit.emissiveColor = new B.Color3(1, 0.62, 0.3).scale(0.12);
    mesh.material = lit;
  }
}
for (const mesh of casters) generator.addShadowCaster(mesh, false);
await scene.whenReadyAsync();

const filtering = new B.HDRFiltering(engine);
for (let bounce = 0; bounce < BOUNCES; bounce += 1) {
  const probe = new B.ReflectionProbe(`room ${bounce}`, 256, scene, true, true, true);
  probe.position = MIDDLE.clone();
  for (const mesh of seen) probe.renderList!.push(mesh);
  probe.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const done = new Promise<void>((resolve) => probe.cubeTexture.onAfterUnbindObservable.addOnce(() => resolve()));
  const texture = probe.cubeTexture;
  scene.customRenderTargets.push(texture);
  draw();
  await done;
  scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(texture), 1);
  texture.sphericalPolynomial = await B.CubeMapToSphericalPolynomialTools.ConvertCubeMapTextureToSphericalPolynomial(texture);
  await filtering.prefilter(texture);
  texture.boundingBoxSize = INSIDE;
  texture.boundingBoxPosition = MIDDLE;
  for (const material of new Set(meshes.map(materialOf))) material.reflectionTexture = texture;
}

const shown = { width: engine.getRenderWidth(true), height: engine.getRenderHeight(true) };
if (time.sun) {
  const map = new B.ReflectiveShadowMap(scene, scene.lights[0] as B.DirectionalLight, { width: 512, height: 512 });
  for (const mesh of solid) map.addMesh(mesh);
  const bounced = new B.GIRSM(map);
  bounced.numSamples = 2048;
  bounced.radius = 0.7;
  bounced.intensity = 0.07;
  const manager = new B.GIRSMManager(scene, shown, { width: Math.ceil(shown.width / 2), height: Math.ceil(shown.height / 2) }, 2048);
  manager.enableBlur = true;
  manager.useQualityBlur = true;
  manager.fullSizeBlur = true;
  manager.blurKernel = 24;
  manager.addGIRSM(bounced);
  manager.addMaterial();
  manager.enable = true;
}
const shade = new B.SSAO2RenderingPipeline('shade', scene, { ssaoRatio: 0.5, blurRatio: 1 }, [camera], true, B.Constants.TEXTURETYPE_HALF_FLOAT);
shade.radius = 1;
shade.totalStrength = 1;
shade.samples = 16;
const final = new B.DefaultRenderingPipeline('final', true, scene, [camera]);
final.samples = 4;
final.fxaaEnabled = true;
final.imageProcessing.toneMappingEnabled = true;
final.imageProcessing.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
final.imageProcessing.exposure = night ? 40 : 0.6;

await scene.whenReadyAsync(true);

run((_seconds, [from, at]) => {
  camera.position.set(...from);
  camera.setTarget(new B.Vector3(...at));
  draw();
});
