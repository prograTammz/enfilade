import * as THREE from 'three/webgpu';
import { screenUV, texture, uniform, vec4 } from 'three/tsl';
import type { Colour } from './eye.ts';
import type { Shift } from './still.ts';

export interface Sharpener {
  add(shift: Shift, share: number, gain: Colour, draw: () => void): void;
  show(): void;
}

const HARDLY = 1e-3;

export function createSharpener(renderer: THREE.WebGPURenderer, camera: THREE.PerspectiveCamera): Sharpener {
  const latest = new THREE.FramebufferTexture(1, 1);
  latest.type = THREE.HalfFloatType;
  const mean = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const [share, brightness] = [uniform(1), uniform(1)];
  const brightest = ({ rgb: { r, g, b } }: THREE.Node<'vec4'>): THREE.Node<'float'> => r.max(g).max(b).mul(brightness);

  const adding = new THREE.NodeMaterial();
  Object.assign(adding, { transparent: true, depthTest: false, depthWrite: false });
  const light = texture(latest, screenUV);
  adding.fragmentNode = vec4(light.rgb.div(brightest(light).add(1)), share);
  const showing = new THREE.NodeMaterial();
  const kept = texture(mean.texture, screenUV);
  showing.fragmentNode = vec4(kept.rgb.div(brightest(kept).oneMinus().max(HARDLY)), 1);
  const [adder, shower] = [new THREE.QuadMesh(adding), new THREE.QuadMesh(showing)];

  const size = new THREE.Vector2();
  const fit = (): void => {
    const { x: width, y: height } = renderer.getDrawingBufferSize(size);
    if (mean.width === width && mean.height === height) return;
    mean.setSize(width, height);
    latest.dispose();
    Object.assign(latest.image as object, { width, height });
    latest.needsUpdate = true;
  };

  return {
    add([across, down], part, gain, draw) {
      fit();
      if (part === 1) brightness.value = Math.max(...gain);
      share.value = part;
      camera.setViewOffset(size.x, size.y, across, down, size.x, size.y);
      draw();
      camera.clearViewOffset();
      renderer.copyFramebufferToTexture(latest);
      renderer.setRenderTarget(mean);
      renderer.autoClear = false;
      adder.render(renderer);
      renderer.autoClear = true;
      renderer.setRenderTarget(null);
    },
    show: () => shower.render(renderer),
  };
}
