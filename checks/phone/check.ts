// Check 4: does the room run on a real phone?
//   npm run check -- phone        at up to 2 pixels per point
//   npm run check -- phone 1.5    at a lower resolution
// Shares the page with your own Tailscale devices only, and stops sharing when it ends.
import { execFile, spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const TAILSCALE = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
const LONGEST_WAIT_MINUTES = 20;

interface PhoneReport {
  readonly finished: boolean;
  readonly passed: boolean;
  readonly frameTimesMs?: readonly number[];
}

export async function run(site: string, [scale = '2']: readonly string[]): Promise<boolean> {
  const { stdout } = await promisify(execFile)(TAILSCALE, ['status', '--json']);
  const { CertDomains } = JSON.parse(stdout) as { CertDomains: string[] | null };
  if (!CertDomains?.[0]) throw new Error('HTTPS is off for your Tailscale network. Turn it on at https://login.tailscale.com/admin/dns');

  const file = new URL(`../results/phone-scale-${scale.replace('.', '-')}.json`, import.meta.url);
  await rm(file, { force: true });
  // In the foreground, so the sharing ends together with this process.
  const sharing = spawn(TAILSCALE, ['serve', new URL(site).port], { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    console.log(`Open this on the phone: https://${CertDomains[0]}/phone/?scale=${scale}`);
    for (let seconds = 0; seconds < LONGEST_WAIT_MINUTES * 60; seconds += 1) {
      await wait(1000);
      if (sharing.exitCode !== null) throw new Error('Tailscale stopped sharing the page');
      const text = await readFile(file, 'utf8').catch(() => null);
      const report = text ? (JSON.parse(text) as PhoneReport) : null;
      if (!report?.finished) continue;
      const { frameTimesMs, ...summary } = report;
      console.log(JSON.stringify(summary, null, 2));
      return report.passed;
    }
    throw new Error(`No result within ${LONGEST_WAIT_MINUTES} minutes`);
  } finally {
    sharing.kill();
  }
}
