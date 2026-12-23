import { execFile, spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { WAYS } from './ways.ts';

const TAILSCALE = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
const LONGEST_WAIT_MINUTES = 30;
const results = (name: string): URL => new URL(`../results/${name}.json`, import.meta.url);

async function waitForResults(by: string, stillSharing: () => boolean): Promise<boolean> {
  for (let second = 0; second < LONGEST_WAIT_MINUTES * 60; second += 1) {
    await wait(1000);
    if (!stillSharing()) throw new Error('Tailscale stopped sharing the page');
    if (!(await readFile(results(`${by}-120-finished`)).catch(() => null))) continue;
    for (const { id } of WAYS) {
      const { frameTimesMs, ...summary } = JSON.parse(await readFile(results(`${by}-120-${id}`), 'utf8')) as Record<string, unknown>;
      console.log(JSON.stringify(summary, null, 2));
    }
    return true;
  }
  throw new Error(`No result within ${LONGEST_WAIT_MINUTES} minutes`);
}

export async function run(site: string, [where = 'iphone']: readonly string[]): Promise<boolean> {
  await Promise.all([...WAYS.map((way) => way.id), 'finished'].map((name) => rm(results(`${where}-120-${name}`), { force: true })));
  if (where !== 'iphone') {
    console.log(`Open ${site}/iphone-120/?by=${where}&unattended&seconds=8`);
    return waitForResults(where, () => true);
  }
  const { stdout } = await promisify(execFile)(TAILSCALE, ['status', '--json']);
  const { CertDomains } = JSON.parse(stdout) as { CertDomains: string[] | null };
  if (!CertDomains?.[0]) throw new Error('HTTPS is off for your Tailscale network');
  const sharing = spawn(TAILSCALE, ['serve', new URL(site).port], { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    console.log(`Open this on the phone: https://${CertDomains[0]}/iphone-120/?log=iphone-120`);
    return await waitForResults(where, () => sharing.exitCode === null);
  } finally {
    sharing.kill();
  }
}
