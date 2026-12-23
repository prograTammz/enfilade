import * as THREE from 'three/webgpu';

export type LoadFile = (path: string) => Promise<Blob>;

export async function loadPicture(load: LoadFile, path: string, kind: 'colour' | 'data'): Promise<THREE.Texture> {
  const bitmap = await createImageBitmap(await load(path), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const picture = new THREE.Texture(bitmap);
  picture.flipY = false;
  picture.colorSpace = kind === 'colour' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return picture;
}
