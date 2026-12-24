import * as THREE from 'three/webgpu';
import { BRDF_Lambert, diffuseColor, float, normalView, positionViewDirection } from 'three/tsl';

type Colour = THREE.Node<'vec3'>;
type LetPass = (towardsLight: THREE.Node<'float'>) => Colour;
type Direct = Parameters<THREE.PhysicalLightingModel['direct']>[0];

const asColour = (node: unknown): Colour => node as Colour;

const LEAF_PASSES = 0.6;
const CLOTH_PASSES = 0.62;
const DENSER = 0.35;
const EDGE_ON = 0.2;
const SEEN_THROUGH = 0.3;
const STEEPEST = 0.05;

class ThinLighting extends THREE.PhysicalLightingModel {
  readonly #passed: LetPass;

  constructor(passed: LetPass) {
    super();
    this.#passed = passed;
  }

  override direct(light: Direct, builder: THREE.NodeBuilder): void {
    super.direct(light, builder);
    const behind = normalView.dot(asColour(light.lightDirection)).negate().clamp();
    const share = asColour(BRDF_Lambert({ diffuseColor: this.#passed(behind) }));
    asColour(light.reflectedLight.directDiffuse).addAssign(asColour(light.lightColor).mul(behind).mul(share));
  }
}

const letPass = (material: THREE.MeshStandardNodeMaterial, passed: LetPass): void => void (material.setupLightingModel = () => new ThinLighting(passed));

export function glowAsLeaf(material: THREE.MeshStandardNodeMaterial): void {
  const own = diffuseColor.rgb;
  letPass(material, () => own.mul(own.div(own.r.max(own.g).max(own.b).max(0.001))).mul(LEAF_PASSES));
}

export function letLightThrough(material: THREE.MeshStandardNodeMaterial): void {
  const layers = normalView.dot(positionViewDirection).abs().max(EDGE_ON).reciprocal();
  letPass(material, (towardsLight) => diffuseColor.rgb.mul(towardsLight.max(STEEPEST).reciprocal().mul(DENSER).negate().exp()).mul(CLOTH_PASSES));
  material.opacityNode = float(SEEN_THROUGH).pow(layers).oneMinus();
  material.side = THREE.DoubleSide;
  material.transparent = true;
}
