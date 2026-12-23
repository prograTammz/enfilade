// Runs one check: npm run check -- <name> [options]
import { createServer } from 'vite';

const checks = {
  images: () => import('./images/check.ts'),
  light: () => import('./light/check.ts'),
  walk: () => import('./walk/check.ts'),
  phone: () => import('./phone/check.ts'),
  threert: () => import('./threert/check.ts'),
  'iphone-120': () => import('./iphone-120/check.ts'),
};

const [name = '', ...options] = process.argv.slice(2);
if (!(name in checks)) {
  console.error(`Unknown check "${name}". Use one of: ${Object.keys(checks).join(', ')}.`);
  process.exit(2);
}

// Its own port, so a check can run while the room is open in "npm run dev". Tailscale only looks at 127.0.0.1,
// and a page that reloaded itself after a file change would spoil a run.
const server = await createServer({ server: { port: 5191, host: '127.0.0.1', hmr: false, ws: false }, logLevel: 'warn' });
await server.listen();
try {
  const { run } = await checks[name as keyof typeof checks]();
  const passed = await run('http://localhost:5191', options);
  console.log(passed ? 'PASSED' : 'FAILED');
  process.exitCode = passed ? 0 : 1;
} finally {
  await server.close();
}
