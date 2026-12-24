import * as THREE from 'three/webgpu';
import type { PlacedItem } from '../home-builder/items.ts';
import type { MadePart } from '../asset-pipeline/made-shape.ts';
import { OWN_MATERIALS, type Home } from '../scene-contract/home.ts';
import { findPlace, type Furniture } from './furniture.ts';
import { splitTriangle, type Corner, type LightShape } from './light-patches.ts';
import { openModel } from './models.ts';

type Colour = readonly [red: number, green: number, blue: number];
type FindColour = (u: number, v: number, corner: number) => Colour | null;

interface Part {
  readonly geometry: THREE.BufferGeometry;
  readonly place: THREE.Matrix4;
  readonly isTwoSided: boolean;
  readonly colourAt: FindColour;
}

const LONGEST = 0.25;
const PICTURE_SIZE = 64;
const HARDLY_THERE = 0.5;

function readPicture(picture: THREE.Texture): (u: number, v: number) => THREE.Vector4 {
  const context = new OffscreenCanvas(PICTURE_SIZE, PICTURE_SIZE).getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture.image as ImageBitmap, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
  const { data } = context.getImageData(0, 0, PICTURE_SIZE, PICTURE_SIZE);
  const place = new THREE.Vector2();
  picture.updateMatrix();
  return (u, v) => {
    const { x, y } = picture.transformUv(place.set(u, v));
    const [column, row] = [x, y].map((share) => Math.min(Math.max(Math.floor(share * PICTURE_SIZE), 0), PICTURE_SIZE - 1)) as [number, number];
    return new THREE.Vector4().fromArray(data, (row * PICTURE_SIZE + column) * 4).divideScalar(255);
  };
}

function findModelColour({ color, map, metalness, metalnessMap, opacity }: THREE.MeshStandardMaterial): FindColour {
  const [colours, metals] = [map && readPicture(map), metalnessMap && readPicture(metalnessMap)];
  const tint = new THREE.Color();
  return (u, v) => {
    const painted = colours?.(u, v);
    if (opacity * (painted?.w ?? 1) < HARDLY_THERE) return null;
    if (painted) tint.setRGB(painted.x, painted.y, painted.z, THREE.SRGBColorSpace).multiply(color);
    else tint.copy(color);
    const matt = 1 - metalness * (metals?.(u, v).z ?? 1);
    return [tint.r * matt, tint.g * matt, tint.b * matt];
  };
}

function openMade({ positions, normals, places, indices, colours, material }: MadePart, materials: ReadonlyMap<string, Colour>): Omit<Part, 'place'> {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
  geometry.setIndex([...indices]);
  const own = materials.get(material)!;
  return { geometry, isTwoSided: false, colourAt: (_u, _v, corner) => (colours ? [0, 1, 2].map((channel) => own[channel]! * colours[corner * 3 + channel]!) as unknown as Colour : own) };
}

function takeShape({ geometry, place, isTwoSided, colourAt }: Part): LightShape {
  const [position, normal, uv] = ['position', 'normal', 'uv'].map((name) => geometry.getAttribute(name)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute | undefined];
  const index = geometry.getIndex()!;
  const turn = new THREE.Matrix3().getNormalMatrix(place);
  const [at, facing] = [new THREE.Vector3(), new THREE.Vector3()];
  const corners = Array.from({ length: position.count }, (_, corner): Corner => {
    at.fromBufferAttribute(position, corner).applyMatrix4(place);
    facing.fromBufferAttribute(normal, corner).applyNormalMatrix(turn);
    return [at.x, at.y, at.z, facing.x, facing.y, facing.z, uv?.getX(corner) ?? 0, uv?.getY(corner) ?? 0];
  });
  const [positions, normals, colours]: [number[], number[], number[]] = [[], [], []];
  for (let first = 0; first < index.count; first += 3) {
    const [a, b, c] = [0, 1, 2].map((step) => index.getX(first + step)) as [number, number, number];
    for (const piece of splitTriangle([corners[a]!, corners[b]!, corners[c]!], LONGEST)) {
      const colour = colourAt((piece[0][6] + piece[1][6] + piece[2][6]) / 3, (piece[0][7] + piece[1][7] + piece[2][7]) / 3, a);
      if (!colour) continue;
      for (const [x, y, z, normalX, normalY, normalZ] of piece) {
        positions.push(x, y, z);
        normals.push(normalX, normalY, normalZ);
      }
      colours.push(...colour);
    }
  }
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), colours: Float32Array.from(colours), isTwoSided };
}

export async function listShapes({ placed, files, made }: Furniture, home: Home): Promise<readonly LightShape[]> {
  const materials = new Map([...OWN_MATERIALS, ...home.materials].map(({ id, colour, metal }): readonly [string, Colour] => [id, metal ? [0, 0, 0] : new THREE.Color(colour).toArray() as [number, number, number]]));
  const models = new Map(await Promise.all([...files].map(async ([name, file]) => {
    const parts = (await openModel(file)).map(({ geometry, material, matrixWorld }) => {
      const own = material as THREE.MeshStandardMaterial;
      return { geometry, matrixWorld, isTwoSided: own.side === THREE.DoubleSide, colourAt: findModelColour(own) };
    });
    return [name, parts] as const;
  })));
  const partsOf = (one: PlacedItem): readonly Part[] => {
    const place = findPlace(one);
    if (one.item.model !== undefined) return models.get(one.item.model)!.map(({ matrixWorld, ...part }) => ({ ...part, place: place.clone().multiply(matrixWorld) }));
    return (made.get(one.item.id) ?? []).filter(({ look }) => look === undefined).map((part) => ({ ...openMade(part, materials), place }));
  };
  return placed.flatMap(partsOf).map(takeShape);
}
