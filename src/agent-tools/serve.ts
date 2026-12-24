import { readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServer, type Plugin } from 'vite';
import { LIGHT_FOLDER } from '../rendering/light-parts.ts';

const ENGINE = resolve(import.meta.dirname, '../..');
const TYPES: Readonly<Record<string, string>> = { '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };

export const LIBRARIES = { include: ['three/webgpu', 'three/tsl', 'three-mesh-bvh', 'three-mesh-bvh/webgpu', 'three/addons/lighting/LightMapper.js', 'three/addons/lighting/RayTracedRadiosity.js', 'three/addons/loaders/GLTFLoader.js', 'three/addons/libs/meshopt_decoder.module.js', '@dimforge/rapier3d-deterministic-compat'] };

export function homeFiles(home: string): Plugin {
  const folder = resolve(basename(home).endsWith('.json') ? dirname(home) : home);
  const main = basename(home).endsWith('.json') ? basename(home) : 'home.json';
  return {
    name: 'home-files',
    configureServer(server) {
      server.middlewares.use('/home/', async (request, response) => {
        const wanted = decodeURIComponent(new URL(request.url ?? '/', 'http://home').pathname).slice(1);
        const file = join(folder, wanted === 'home.json' ? main : wanted);
        const type = TYPES[file.slice(file.lastIndexOf('.'))];
        const content = relative(folder, file).startsWith('..') || !type ? null : await readFile(file).catch(() => null);
        const missing = wanted.startsWith(LIGHT_FOLDER) ? 204 : 404;
        response.statusCode = content ? 200 : missing;
        response.setHeader('content-type', type ?? 'text/plain');
        response.setHeader('cache-control', 'no-store');
        response.end(content ?? (missing === 204 ? undefined : 'Not found'));
      });
    },
  };
}

export interface Served {
  readonly address: string;
  close(): Promise<void>;
}

export async function serveHome(home: string): Promise<Served> {
  const server = await createServer({ root: ENGINE, configFile: false, logLevel: 'error', plugins: [homeFiles(home)], optimizeDeps: LIBRARIES, server: { host: '127.0.0.1', port: 0, hmr: false, ws: false } });
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  return { address: `http://127.0.0.1:${port}`, close: () => server.close() };
}
