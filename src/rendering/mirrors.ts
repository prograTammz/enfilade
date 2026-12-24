import * as THREE from 'three/webgpu';
import { Fn, If, int, normalWorld, normalWorldGeometry, positionWorld, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Building } from '../home-builder/build-home.ts';
import type { Vec3 } from '../home-builder/surface.ts';
import type { Room } from '../scene-contract/home.ts';
import { dot, findFlatMirrors, type Corners, type Triangle } from './flat-mirror.ts';
import { aimThroughMirror, chooseFront, findBounds, findRoomsInView, normalOf, overlap, WHOLE, type Bounds } from './mirror-view.ts';

export interface Mirrors {
  add(mesh: THREE.Mesh, faces: readonly Corners[], room: string): void;
  draw(camera: THREE.Camera, doorTurns: readonly number[]): void;
  getReady(camera: THREE.Camera, drawRoom: () => void): void;
}

interface Mirror {
  readonly mesh: THREE.Mesh;
  readonly corners: Corners;
  readonly room: string;
  readonly plain: THREE.Material;
  readonly clear: THREE.Material;
  readonly toPicture: { value: THREE.Matrix4 };
  readonly edges: { value: THREE.Vector4 };
}

interface Part {
  readonly mirror: Mirror;
  readonly bounds: Bounds;
}

const LARGEST_SIDE = 1536;
const SHARP_SAMPLES = 4;
const MARGIN = 2;
const [SAME_WAY, SAME_PLACE] = [0.99, 0.003];
const LOOKED_AT = 128;

type Finish = Pick<THREE.MeshStandardMaterial, 'roughness' | 'metalness' | 'roughnessMap' | 'transparent'>;
type Look = (across: number, down: number) => readonly [roughness: number, metalness: number];

function lookAtMaterial({ roughness, metalness, roughnessMap: picture }: Finish): Look {
  if (!picture) return () => [roughness, metalness];
  const context = new OffscreenCanvas(LOOKED_AT, LOOKED_AT).getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture.image as ImageBitmap, 0, 0, LOOKED_AT, LOOKED_AT);
  const { data } = context.getImageData(0, 0, LOOKED_AT, LOOKED_AT);
  const cell = (part: number): number => Math.floor((part - Math.floor(part)) * LOOKED_AT);
  return (across, down) => {
    const at = (cell(down) * LOOKED_AT + cell(across)) * 4;
    return [(roughness * data[at + 1]!) / 255, (metalness * data[at + 2]!) / 255];
  };
}

export function findFacesOf(geometry: THREE.BufferGeometry, material: Finish, place: THREE.Matrix4): readonly Corners[] {
  if (material.metalness === 0 || material.transparent) return [];
  const { position, uv } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const look = lookAtMaterial(material);
  const count = geometry.index?.count ?? position!.count;
  const corner = new THREE.Vector3();
  const triangles = Array.from({ length: count / 3 }, (_, triangle): Triangle => {
    const own = [0, 1, 2].map((step) => geometry.index?.getX(triangle * 3 + step) ?? triangle * 3 + step);
    const middle = (axis: 'getX' | 'getY'): number => own.reduce((sum, index) => sum + (uv?.[axis](index) ?? 0), 0) / 3;
    const [roughness, metalness] = look(middle('getX'), middle('getY'));
    return { corners: own.map((index) => corner.fromBufferAttribute(position!, index).applyMatrix4(place).toArray()) as unknown as Triangle['corners'], roughness, metalness };
  });
  return findFlatMirrors(triangles);
}

export function createMirrors(renderer: THREE.WebGPURenderer, scene: THREE.Scene, rooms: readonly Room[], { holes, swings }: Building): Mirrors {
  const mirrors: Mirror[] = [];
  const picture = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, samples: SHARP_SAMPLES });
  picture.scissorTest = true;
  const [mirrored, eye, buffer, toScreen] = [new THREE.Camera(), new THREE.Vector3(), new THREE.Vector2(), new THREE.Matrix4()];
  mirrored.matrixWorldAutoUpdate = false;

  const seeThrough = ({ corners, toPicture, edges }: Pick<Mirror, 'corners' | 'toPicture' | 'edges'>, others: THREE.Node): THREE.Node => {
    const [normal, depth] = [vec3(...normalOf(corners)), dot(normalOf(corners), corners[0])];
    return Fn((builder: THREE.NodeBuilder) => {
      const { getUV } = builder.context as { readonly getUV: () => THREE.Node };
      if (getUV() === (normalWorld as unknown)) return vec3(0);
      const light = vec3(0).toVar();
      const isGlass = normalWorldGeometry.dot(normal).greaterThan(SAME_WAY).and(positionWorld.dot(normal).sub(depth).abs().lessThan(SAME_PLACE));
      If(isGlass, () => {
        const place = toPicture as unknown as THREE.Node<'mat4'>;
        const at = place.mul(vec4(positionWorld, 1)).toVar();
        const limits = edges as unknown as THREE.Node<'vec4'>;
        light.assign(texture(picture.texture, vec2(at.xy.div(at.w)).clamp(limits.xy, limits.zw)).level(int(0)).rgb);
      }).Else(() => void light.assign(others as THREE.Node<'vec3'>));
      return light;
    })();
  };

  const findParts = (camera: THREE.Camera, doorTurns: readonly number[]): readonly Part[] => {
    eye.setFromMatrixPosition(camera.matrixWorld);
    toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const isAhead = ({ corners }: Mirror): boolean => dot(normalOf(corners), eye.toArray() as Vec3) > dot(normalOf(corners), corners[0]);
    const ahead = mirrors.filter(isAhead).flatMap((mirror) => {
      const bounds = findBounds(mirror.corners, toScreen);
      return bounds ? [{ mirror, bounds }] : [];
    });
    if (ahead.length === 0) return [];
    const isOpen = ({ opening: { kind, id } }: Building['holes'][number]): boolean => kind !== 'door' || (doorTurns[swings.findIndex((swing) => swing.id === id)] ?? 0) > 0;
    const inView = findRoomsInView(rooms, holes, isOpen, [eye.x, eye.z], toScreen);
    return ahead.flatMap(({ mirror, bounds }) => {
      const seen = inView.get(mirror.room);
      const shared = seen && overlap(bounds, seen);
      return shared ? [{ mirror, bounds: shared }] : [];
    });
  };

  const drawParts = (parts: readonly Part[], camera: THREE.Camera): void => {
    for (const { mesh, plain } of mirrors) mesh.material = plain;
    if (parts.length === 0) return;
    const { x: width, y: height } = renderer.getDrawingBufferSize(buffer);
    const side = Math.min(LARGEST_SIDE, Math.ceil(Math.sqrt(width * height)));
    if (picture.width !== side) picture.setSize(side, side);
    const wanted = parts.map(({ bounds: { left, right, low, high } }) => [((right - left) / 2) * width + MARGIN * 2, ((high - low) / 2) * height + MARGIN * 2] as const);
    const share = Math.min(1, side / Math.max(...wanted.map(([wide]) => wide)), side / wanted.reduce((sum, [, tall]) => sum + tall, 0));
    mirrored.coordinateSystem = renderer.coordinateSystem;
    let top = 0;
    parts.forEach(({ mirror: { mesh, corners, toPicture, edges }, bounds: { left, right, low, high } }, index) => {
      const [wide, tall] = wanted[index]!.map((size) => Math.max(Math.floor(size * share), 1)) as [number, number];
      const [across, up] = [(MARGIN * 2) / width, (MARGIN * 2) / height];
      aimThroughMirror(mirrored, camera, corners, { left: left - across, right: right + across, low: low - up, high: high + up });
      picture.viewport.set(0, top, wide, tall);
      picture.scissor.copy(picture.viewport);
      renderer.autoClear = index === 0;
      renderer.setRenderTarget(picture);
      mesh.visible = false;
      renderer.render(scene, mirrored);
      mesh.visible = true;
      const [scaleX, scaleY] = [wide / side / 2, tall / side / 2];
      toPicture.value.set(scaleX, 0, 0, scaleX, 0, -scaleY, 0, top / side + scaleY, 0, 0, 1, 0, 0, 0, 0, 1).multiply(mirrored.projectionMatrix).multiply(mirrored.matrixWorldInverse);
      edges.value.set(0.5 / side, (top + 0.5) / side, (wide - 0.5) / side, (top + tall - 0.5) / side);
      top += tall;
    });
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    for (const { mirror: { mesh, clear } } of parts) mesh.material = clear;
  };

  return {
    add(mesh, faces, room) {
      const corners = chooseFront(faces, rooms.find(({ id }) => id === room)!);
      const plain = mesh.material as THREE.MeshStandardNodeMaterial;
      const own = { corners, toPicture: uniform(new THREE.Matrix4()), edges: uniform(new THREE.Vector4()) };
      const clear = Object.assign(plain.clone(), { envNode: seeThrough(own, plain.envNode!) });
      mirrors.push({ mesh, room, plain, clear, ...own });
    },
    draw: (camera, doorTurns) => drawParts(findParts(camera, doorTurns), camera),
    getReady(camera, drawRoom) {
      drawParts(mirrors.slice(0, 1).map((mirror) => ({ mirror, bounds: WHOLE })), camera);
      for (const { mesh, clear } of mirrors) Object.assign(mesh, { material: clear, frustumCulled: false });
      drawRoom();
      for (const { mesh } of mirrors) mesh.frustumCulled = true;
    },
  };
}
