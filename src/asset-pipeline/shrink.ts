import type { Document } from '@gltf-transform/core';
import { compressTexture, dedup, join, listTextureSlots, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { reduceTriangles } from './triangles.ts';

export interface Budget {
  readonly triangles: number;
  readonly texture: number;
}

const QUALITY = { normalTexture: 90, baseColorTexture: 85, other: 80 } as const;

async function shrinkTextures(model: Document, most: number): Promise<void> {
  await Promise.all(
    model.getRoot().listTextures().map((texture) => {
      const slots = listTextureSlots(texture);
      const quality = slots.includes('normalTexture') ? QUALITY.normalTexture : slots.includes('baseColorTexture') ? QUALITY.baseColorTexture : QUALITY.other;
      return compressTexture(texture, { encoder: sharp, targetFormat: 'webp', resize: [most, most], quality, effort: 80 });
    }),
  );
}

export async function shrink(model: Document, { triangles, texture }: Budget): Promise<void> {
  await model.transform(dedup(), join());
  await reduceTriangles(model, triangles);
  await shrinkTextures(model, texture);
  await MeshoptEncoder.ready;
  await model.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
}
