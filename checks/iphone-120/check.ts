import { execFile, spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { WAYS } from './ways.ts';

const TAILSCALE = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
const LONGEST_WAIT_MINUTES = 30;
const TESTS = {
  ways: { page: 'iphone-120/', reports: [...WAYS.map((way) => way.id), 'finished'], last: 'finished' },
  bars: { page: 'iphone-120/bars/', reports: ['bars'], last: 'bars' },
};

export async function run(site: string, [name = 'bars', where = 'iphone']: readonly string[]): Promise<boolean> {
  if (!Object.hasOwn(TESTS, name)) throw new Error(`Use one of: ${Object.keys(TESTS).join(', ')}`);
  const { page, reports, last } = TESTS[name as keyof typeof TESTS];
  const fileFor = (report: string): URL => new URL(`../results/${where}-120-${report}.json`, import.meta.url);
  await Promise.all(reports.map((report) => rm(fileFor(report), { force: true })));

  let address = site;
  let sharing: ReturnType<typeof spawn> | null = null;
  if (where === 'iphone') {
    const { stdout } = await promisify(execFile)(TAILSCALE, ['status', '--json']);
    const { CertDomains } = JSON.parse(stdout) as { CertDomains: string[] | null };
    if (!CertDomains?.[0]) throw new Error('HTTPS is off for your Tailscale network');
    address = `https://${CertDomains[0]}`;
    sharing = spawn(TAILSCALE, ['serve', new URL(site).port], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
  try {
    console.log(`Open ${address}/${page}?by=${where}&log=${where}-120-${name}`);
    for (let second = 0; second < LONGEST_WAIT_MINUTES * 60; second += 1) {
      await wait(1000);
      if (sharing && sharing.exitCode !== null) throw new Error('Tailscale stopped sharing the page');
      if (!(await readFile(fileFor(last)).catch(() => null))) continue;
      for (const report of reports) {
        const { frameTimesMs, ...summary } = JSON.parse(await readFile(fileFor(report), 'utf8')) as Record<string, unknown>;
        console.log(JSON.stringify(summary));
      }
      return true;
    }
    throw new Error(`No result within ${LONGEST_WAIT_MINUTES} minutes`);
  } finally {
    sharing?.kill();
  }
}
