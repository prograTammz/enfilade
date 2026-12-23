import { writeFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const LARGEST_REPORT = 5_000_000;

/** Lets a browser we can't drive hand back its results: POST /report/<name> saves checks/results/<name>.json. */
const receiveReports: Plugin = {
  name: 'receive-reports',
  configureServer(server) {
    server.middlewares.use('/report/', async (request, response) => {
      const name = request.url?.slice(1) ?? '';
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > LARGEST_REPORT) break;
      }
      try {
        if (request.method !== 'POST' || !/^[a-z0-9-]{1,60}$/.test(name) || body.length > LARGEST_REPORT) throw new Error('Not a report');
        const report = JSON.stringify(JSON.parse(body), null, 2);
        await writeFile(new URL(`./checks/results/${name}.json`, import.meta.url), `${report}\n`);
        response.statusCode = 204;
      } catch {
        response.statusCode = 400;
      }
      response.end();
    });
  },
};

export default defineConfig({
  root: 'checks',
  plugins: [receiveReports],
  // Clear of the ports used by other projects on this Mac (5173, 5174, 8787).
  // Tailscale passes the phone's requests on under this Mac's private .ts.net name.
  server: { port: 5190, strictPort: true, allowedHosts: ['.ts.net'] },
});
