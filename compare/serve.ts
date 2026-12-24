import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createServer, type InlineConfig } from 'vite';
import { homeFiles } from '../src/agent-tools/serve.ts';

const ADDONS = ['lighting/LightMapper.js', 'lighting/RayTracedRadiosity.js', 'libs/meshopt_decoder.module.js', 'loaders/GLTFLoader.js', 'tsl/display/GTAONode.js', 'tsl/display/ReprojectedBeautyNode.js', 'tsl/display/SSRNode.js', 'tsl/display/TRAANode.js', 'utils/GutterFillGenerator.js', 'utils/SeamStitchGenerator.js', 'utils/unwrapUVs.js'];
const BABYLON = ['@babylonjs/core', '@babylonjs/loaders/glTF/index.js', 'meshoptimizer/decoder'];
const THREE = ['three/webgpu', 'three/tsl', ...ADDONS.map((name) => `three/addons/${name}`)];

const ENGINE = resolve(import.meta.dirname, '..');
export const setup: InlineConfig = { root: import.meta.dirname, configFile: false, logLevel: 'error', cacheDir: resolve(import.meta.dirname, 'node_modules/.vite'), plugins: [homeFiles(resolve(ENGINE, 'homes/apartment'))], optimizeDeps: { include: [...THREE, ...BABYLON], entries: [] } };

export async function serve(): Promise<{ readonly address: string; close(): Promise<void> }> {
  const server = await createServer({ ...setup, server: { host: '127.0.0.1', port: 0, hmr: false, ws: false, fs: { allow: [ENGINE] } } });
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  return { address: `http://127.0.0.1:${port}`, close: () => server.close() };
}
