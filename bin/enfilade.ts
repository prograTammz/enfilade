#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { check, describeCheck, type CheckResult } from '../src/agent-tools/check.ts';

const USAGE = `Usage:
  enfilade check <home>    Is the scene file valid, and does everything fit?
  enfilade shot <home> --from 1.2,3.4 --look 4,2
                           Saves one picture. Places are x,z or x,z,height in metres.
                           Also: --out picture.png, --size 1920x1080
  enfilade bake <home>     Calculates how light bounces through the home, and saves it with the home.
                           Takes about half a minute. Also: --rays 4096 for a finer result
  enfilade import <model.glb> <home> --source https://... --licence CC0-1.0
                           Saves a smaller copy of a 3D file with the home, at its real size.
                           Also: --name dining-chair, --height 0.9 (its real height in metres),
                           --triangles 20000, --texture 1024 (the most it may use)

<home> is a folder with a home.json, or the file itself.
Add --json for output that a program can read.`;

class Misused extends Error {}

const OPTIONS = {
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', default: false },
  from: { type: 'string' },
  look: { type: 'string' },
  out: { type: 'string', default: 'shot.png' },
  size: { type: 'string', default: '1920x1080' },
  rays: { type: 'string', default: '1024' },
  source: { type: 'string' },
  licence: { type: 'string' },
  name: { type: 'string' },
  height: { type: 'string' },
  triangles: { type: 'string', default: '20000' },
  texture: { type: 'string', default: '1024' },
} as const;

interface Options {
  readonly json: boolean;
  readonly from?: string;
  readonly look?: string;
  readonly out: string;
  readonly size: string;
  readonly rays: string;
  readonly source?: string;
  readonly licence?: string;
  readonly name?: string;
  readonly height?: string;
  readonly triangles: string;
  readonly texture: string;
}

async function checkFile(path: string | undefined, purpose: string): Promise<CheckResult> {
  if (!path) throw new Misused(`Say which home to ${purpose}.`);
  return check(path).catch((error: NodeJS.ErrnoException) => {
    throw error.code === 'ENOENT' ? new Misused(`There is no home at ${error.path}.`) : error;
  });
}

async function runCheck([path]: readonly string[], { json }: Options): Promise<number> {
  const result = await checkFile(path, 'check');
  const { ok, file, problems, light } = result;
  console.log(json ? JSON.stringify({ ok, file, problems, light }, null, 2) : describeCheck(result));
  return ok ? 0 : 1;
}

async function runShot([path]: readonly string[], { json, from, look, out, size }: Options): Promise<number> {
  const result = await checkFile(path, 'photograph');
  if (!result.ok) {
    console.log(describeCheck(result));
    return 1;
  }
  const isPlace = (text: string | undefined): text is string => /^-?[\d.]+(,-?[\d.]+){1,2}$/.test(text ?? '');
  if (!isPlace(from) || !isPlace(look)) throw new Misused('Give two places in metres, such as --from 1.2,3.4 --look 4,2.');
  const [, width, height] = /^(\d{2,4})x(\d{2,4})$/.exec(size) ?? [];
  if (!width || !height) throw new Misused('Give the size in pixels, such as --size 1920x1080.');
  const { takeShot } = await import('../src/agent-tools/shot.ts');
  await writeFile(out, await takeShot(path!, { from, look, width: Number(width), height: Number(height) }));
  console.log(json ? JSON.stringify({ ok: true, out }) : `Saved ${out}.`);
  return 0;
}

async function runBake([path]: readonly string[], { json, rays }: Options): Promise<number> {
  const result = await checkFile(path, 'bake');
  if (!result.ok) {
    console.log(describeCheck(result));
    return 1;
  }
  if (!/^\d{1,5}$/.test(rays) || Number(rays) === 0) throw new Misused('Give the number of rays for each point, such as --rays 1024.');
  const [{ bake }, { LIGHT_FILE }] = await Promise.all([import('../src/agent-tools/bake.ts'), import('../src/rendering/light-file.ts')]);
  const light = await bake(path!, Number(rays));
  const out = join(dirname(result.file), LIGHT_FILE);
  await writeFile(out, light);
  console.log(json ? JSON.stringify({ ok: true, out, bytes: light.length }) : `Saved ${out}, ${(light.length / 1e6).toFixed(1)} MB.`);
  return 0;
}

async function runImport([file, path]: readonly string[], { json, source, licence, name, height, triangles, texture }: Options): Promise<number> {
  if (!file || !/\.(glb|gltf)$/i.test(file)) throw new Misused('Say which 3D file to import. It must end in .glb or .gltf.');
  const missing = [source?.trim() ? [] : ['--source with the page it came from'], licence?.trim() ? [] : ['--licence, such as CC0-1.0']].flat();
  if (missing.length > 0) throw new Misused(`Every model needs a known origin. Add ${missing.join(' and ')}.`);
  const chosen = name ?? basename(file, extname(file));
  if (!/^\w[\w-]*$/.test(chosen)) throw new Misused(`"${chosen}" cannot be a name. Give one in letters, numbers and dashes, such as --name dining-chair.`);
  const [tall, most, pixels] = [height === undefined ? null : Number(height), Number(triangles), Number(texture)];
  if (tall !== null && !(tall > 0 && tall < 20)) throw new Misused('Give the real height in metres, such as --height 0.9.');
  if (!Number.isInteger(most) || most < 12) throw new Misused('Give the most triangles it may use, such as --triangles 20000.');
  if (!Number.isInteger(pixels) || pixels < 16) throw new Misused('Give the most pixels a picture may be wide, such as --texture 1024.');
  const home = await checkFile(path, 'import it into');
  if (!existsSync(file)) throw new Misused(`There is no file at ${file}.`);
  const { importModel } = await import('../src/asset-pipeline/import.ts');
  const { describeSize } = await import('../src/asset-pipeline/real-size.ts');
  const { record, out, warnings } = await importModel({ file, home: dirname(home.file), name: chosen, source: source!, licence: licence!, height: tall, budget: { triangles: most, texture: pixels } });
  const summary = `Saved ${out}: ${describeSize(record.size)} (width, height, depth), ${record.original.triangles} triangles down to ${record.triangles}, ${(record.bytes / 1e6).toFixed(2)} MB.`;
  console.log(json ? JSON.stringify({ ok: true, out, ...record, warnings }, null, 2) : [summary, ...warnings.map((warning) => `Warning: ${warning}`)].join('\n'));
  return 0;
}

const COMMANDS: Readonly<Record<string, typeof runCheck>> = { check: runCheck, shot: runShot, bake: runBake, import: runImport };

async function run(): Promise<number> {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: OPTIONS });
  const [name, ...rest] = positionals;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (!name) throw new Misused('Say what to do.');
  if (!Object.hasOwn(COMMANDS, name)) throw new Misused(`There is no command called "${name}".`);
  return COMMANDS[name]!(rest, values);
}

try {
  process.exitCode = await run();
} catch (error) {
  const { code } = error as NodeJS.ErrnoException;
  if (!(error instanceof Misused) && !code?.startsWith('ERR_PARSE_ARGS')) throw error;
  console.error(`${(error as Error).message}\n\n${USAGE}`);
  process.exitCode = 2;
}
