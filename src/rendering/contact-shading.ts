import * as THREE from 'three/webgpu';
import { builtinAOContext, float, Fn, int, ivec2, Loop, mix, perspectiveDepthToViewZ, positionView, screenSize, screenUV, texture, textureLoad, textureSize, uniform, vec2, vec4 } from 'three/tsl';
import GTAONode from 'three/addons/tsl/display/GTAONode.js';
import { drawPlainly } from './plain-pass.ts';

export interface ContactShading {
  readonly strength: { value: number };
  readonly distances: THREE.Texture;
  prepare(): void;
}

const REACH = 0.7;
const THICKNESS = 0.3;
const SAMPLES = 18;
const MOST_PIXELS = 960 * 540;
const DEPTH_OF_SHADE = 1.4;
const DARKEST = 0.2;
const BLUR = 5;
const SAME_DEPTH = 0.02;
const HARDLY = 1e-4;

type Number = THREE.Node<'float'>;
const alike = (depth: Number, other: Number, slope: Number | number): Number => other.sub(depth).abs().div(depth.abs().mul(SAME_DEPTH).add(slope)).negate().exp();
const smaller = (a: Number, b: Number): Number => a.abs().lessThan(b.abs()).select(a, b);

export function chooseShadeSize(width: number, height: number): readonly [number, number] {
  const scale = Math.min(0.5, Math.sqrt(MOST_PIXELS / (width * height)));
  return [Math.max(Math.round(width * scale), 1), Math.max(Math.round(height * scale), 1)];
}

class SmallShade extends GTAONode {
  size: readonly [number, number] = [1, 1];

  override setSize(): void {
    super.setSize(...this.size);
  }
}

function cutOutPlainly({ map, alphaMap, alphaTest, opacity }: THREE.MeshStandardMaterial): THREE.Material {
  return Object.assign(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, map, alphaMap, alphaTest, opacity }), { allowOverride: false });
}

export function createContactShading(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, pieces: readonly THREE.Mesh[]): ContactShading {
  const cutOut = pieces.flatMap((mesh) => {
    const own = mesh.material as THREE.MeshStandardMaterial;
    return own.alphaTest > 0 ? [{ mesh, own, plainly: cutOutPlainly(own) }] : [];
  });
  const depth = new THREE.DepthTexture(1, 1);
  const distances = new THREE.RenderTarget(1, 1, { count: 0, depthTexture: depth });
  const plain = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const rough = new SmallShade(texture(depth), null as unknown as THREE.Node<'vec3'>, camera);
  rough.radius.value = REACH;
  rough.thickness.value = THICKNESS;
  rough.samples.value = SAMPLES;
  rough.scale.value = DEPTH_OF_SHADE;
  const smooth = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

  const [near, far] = [uniform(camera.near), uniform(camera.far)];
  const smoothing = new THREE.NodeMaterial();
  const shade = rough.getTextureNode();
  smoothing.fragmentNode = Fn(() => {
    const step = vec2(textureSize(shade, int(0))).reciprocal();
    const depthAt = (across: Number, down: Number) => texture(depth, screenUV.add(vec2(across, down).mul(step))).level(int(0)).r;
    const distanceOf = (stored: Number) => perspectiveDepthToViewZ(stored, near, far);
    const [none, one] = [float(0), float(1)];
    const middle = depthAt(none, none).toVar();
    const rise = vec2(
      smaller(depthAt(one, none).sub(middle), middle.sub(depthAt(one.negate(), none))),
      smaller(depthAt(none, one).sub(middle), middle.sub(depthAt(none, one.negate()))),
    ).toVar();
    const own = distanceOf(middle).toVar();
    const sum = vec2(0).toVar();
    Loop(BLUR * BLUR, ({ i }) => {
      const cell = vec2(int(i).mod(BLUR), int(i).div(BLUR)).sub((BLUR - 1) / 2).toVar();
      const share = alike(distanceOf(middle.add(rise.dot(cell))), distanceOf(depthAt(cell.x, cell.y)), 0).toVar();
      sum.addAssign(vec2(shade.sample(screenUV.add(cell.mul(step))).r.mul(share), share));
    });
    return vec4(sum.x.div(sum.y.max(HARDLY)), own, 0, 1);
  })();
  const sheet = new THREE.QuadMesh(smoothing);

  const strength = uniform(1);
  const found = Fn(() => {
    const size = vec2(textureSize(texture(smooth.texture), int(0))).toVar();
    const slope = positionView.z.fwidth().mul(screenSize.x.div(size.x)).toVar();
    const place = screenUV.mul(size).sub(0.5).toVar();
    const base = place.floor().toVar();
    const part = place.sub(base).toVar();
    const sum = vec2(0).toVar();
    for (const [across, up] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const cell = textureLoad(smooth.texture, ivec2(base.add(vec2(across, up)).clamp(vec2(0), size.sub(1))));
      const share = (across ? part.x : part.x.oneMinus()).mul(up ? part.y : part.y.oneMinus()).mul(alike(positionView.z, cell.y, slope)).add(HARDLY).toVar();
      sum.addAssign(vec2(cell.x.mul(share), share));
    }
    return mix(1, mix(DARKEST, 1, sum.x.div(sum.y)), strength);
  })();
  renderer.contextNode = builtinAOContext(found);

  const size = new THREE.Vector2();
  return {
    strength,
    distances: smooth.texture,
    prepare() {
      if (strength.value === 0) return;
      const { x: width, y: height } = renderer.getDrawingBufferSize(size);
      rough.size = chooseShadeSize(width, height);
      distances.setSize(...rough.size);
      smooth.setSize(...rough.size);
      renderer.transparent = false;
      renderer.setRenderTarget(distances);
      for (const { mesh, plainly } of cutOut) mesh.material = plainly;
      drawPlainly(scene, plain, () => renderer.render(scene, camera));
      for (const { mesh, own } of cutOut) mesh.material = own;
      renderer.transparent = true;
      renderer.setRenderTarget(smooth);
      sheet.render(renderer);
      renderer.setRenderTarget(null);
    },
  };
}
