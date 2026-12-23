import type { Document, Mesh, Node, Scene } from '@gltf-transform/core';
import { clearNodeTransform, flatten, getBounds, prune, transformMesh } from '@gltf-transform/functions';
import type { Size } from './real-size.ts';

const measure = (scene: Scene): { readonly size: Size; readonly middle: Size; readonly bottom: number } => {
  const { min, max } = getBounds(scene);
  const along = (axis: 0 | 1 | 2, from: number, to: number): number => max[axis] * to + min[axis] * from;
  return { size: [along(0, -1, 1), along(1, -1, 1), along(2, -1, 1)], middle: [along(0, 0.5, 0.5), along(1, 0.5, 0.5), along(2, 0.5, 0.5)], bottom: min[1] };
};

function giveOwnMeshes(nodes: readonly Node[]): readonly Mesh[] {
  const used = new Set<Mesh>();
  return nodes.map((node) => {
    const mesh = node.getMesh()!;
    if (!used.has(mesh)) return used.add(mesh), mesh;
    const own = mesh.clone();
    for (const primitive of own.listPrimitives()) {
      const copy = primitive.clone();
      for (const name of copy.listSemantics()) copy.setAttribute(name, copy.getAttribute(name)!.clone());
      own.removePrimitive(primitive).addPrimitive(copy);
    }
    node.setMesh(own);
    return own;
  });
}

export async function settle(model: Document, height: number | null): Promise<Size> {
  const root = model.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error('The file has no scene, so there is nothing to import.');
  for (const other of root.listScenes()) if (other !== scene) other.dispose();
  for (const extra of [...root.listAnimations(), ...root.listSkins(), ...root.listCameras()]) extra.dispose();
  await model.transform(flatten(), prune({ keepAttributes: false, keepLeaves: false }));
  const nodes = root.listNodes().filter((node) => node.getMesh());
  if (nodes.length === 0) throw new Error('The file holds no shapes, so there is nothing to import.');
  const meshes = giveOwnMeshes(nodes);
  for (const node of nodes) clearNodeTransform(node);
  const { size, middle, bottom } = measure(scene);
  const scale = height === null ? 1 : height / size[1];
  for (const mesh of meshes) transformMesh(mesh, [scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, -middle[0] * scale, -bottom * scale, -middle[2] * scale, 1]);
  return [size[0] * scale, size[1] * scale, size[2] * scale];
}
