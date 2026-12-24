#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { existsSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, dirname, extname } from 'node:path';
import { check, describeCheck, type CheckResult } from '../src/agent-tools/check.ts';

const USAGE = `Usage:
  enfilade check <home>    Is the scene file valid, and does everything fit?
  enfilade shot <home> --from 1.2,3.4 --look 4,2
                           Saves one picture. Places are x,z or x,z,height in metres.
                           Also: --time night (one of the times in the scene file),
                           --out picture.png, --size 1920x1080
  enfilade bake <home>     Calculates how light bounces through the home, and saves it with the home.
                           Only does what changed since the last time. Also: --rays 4096 for a finer
                           result, --again to do all of it
  enfilade import <model.glb> <home> --source https://... --licence CC0-1.0
                           Saves a smaller copy of a 3D file with the home, at its real size.
                           Also: --name dining-chair, --height 0.9 (its real height in metres),
                           --triangles 20000, --texture 1024 (the most it may use)
  enfilade import <folder> <home> --covers 2.4 --source https://... --licence CC0-1.0
                           Saves the pictures of a floor, wall or fabric with the home, and gives the
                           material to add to home.json. --covers is how many metres one picture covers.

<home> is a folder with a home.json, or the file itself.
Add --json for output that a program can read.`;

class Misused extends Error {}

const OPTIONS = {
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', default: false },
  from: { type: 'string' },
  look: { type: 'string' },
  time: { type: 'string' },
  out: { type: 'string', default: 'shot.png' },
  size: { type: 'string', default: '1920x1080' },
  rays: { type: 'string', default: '1024' },
  again: { type: 'boolean', default: false },
  source: { type: 'string' },
  licence: { type: 'string' },
  name: { type: 'string' },
  height: { type: 'string' },
  triangles: { type: 'string', default: '20000' },
  texture: { type: 'string' },
  covers: { type: 'string' },
} as const;

interface Options {
  readonly json: boolean;
  readonly from?: string;
  readonly look?: string;
  readonly time?: string;
  readonly out: string;
  readonly size: string;
  readonly rays: string;
  readonly again: boolean;
  readonly source?: string;
  readonly licence?: string;
  readonly name?: string;
  readonly height?: string;
  readonly triangles: string;
  readonly texture?: string;
  readonly covers?: string;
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

async function runShot([path]: readonly string[], { json, from, look, time, out, size }: Options): Promise<number> {
  const result = await checkFile(path, 'photograph');
  if (!result.ok) {
    console.log(describeCheck(result));
    return 1;
  }
  const isPlace = (text: string | undefined): text is string => /^-?[\d.]+(,-?[\d.]+){1,2}$/.test(text ?? '');
  if (!isPlace(from) || !isPlace(look)) throw new Misused('Give two places in metres, such as --from 1.2,3.4 --look 4,2.');
  const [, width, height] = /^(\d{2,4})x(\d{2,4})$/.exec(size) ?? [];
  if (!width || !height) throw new Misused('Give the size in pixels, such as --size 1920x1080.');
  const times = result.home!.times.map(({ id }) => id);
  if (time !== undefined && !times.includes(time)) throw new Misused(`There is no time called "${time}" in this home. Use one of: ${times.join(', ')}.`);
  const { takeShot } = await import('../src/agent-tools/shot.ts');
  await writeFile(out, await takeShot(path!, { from, look, width: Number(width), height: Number(height), ...(time === undefined ? {} : { time }) }));
  console.log(json ? JSON.stringify({ ok: true, out }) : `Saved ${out}.`);
  return 0;
}

async function runBake([path]: readonly string[], { json, rays, again }: Options): Promise<number> {
  const result = await checkFile(path, 'bake');
  if (!result.ok) {
    console.log(describeCheck(result));
    return 1;
  }
  if (!/^\d{1,5}$/.test(rays) || Number(rays) === 0) throw new Misused('Give the number of rays for each point, such as --rays 1024.');
  const { bake } = await import('../src/agent-tools/bake.ts');
  const wanted = [...result.lightFiles].filter(([, state]) => again || state !== 'ready').map(([file]) => file);
  const saved = wanted.length > 0 ? await bake(path!, dirname(result.file), wanted, Number(rays)) : [];
  const described = saved.map(({ out, bytes }) => `Saved ${out}, ${(bytes / 1e6).toFixed(1)} MB.`);
  console.log(json ? JSON.stringify({ ok: true, saved }) : described.join('\n') || 'Its light is baked, and nothing has changed since. Add --again to bake it anew.');
  return 0;
}

function readOrigin({ source, licence }: Options): { readonly source: string; readonly licence: string } {
  if (source?.trim() && licence?.trim()) return { source, licence };
  const missing = [source?.trim() ? [] : ['--source with the page it came from'], licence?.trim() ? [] : ['--licence, such as CC0-1.0']].flat();
  throw new Misused(`Everything in a home needs a known origin. Add ${missing.join(' and ')}.`);
}

function readNumber(text: string, least: number, most: number, ask: string): number {
  const value = Number(text);
  if (!text.trim() || !(value >= least && value <= most)) throw new Misused(ask);
  return value;
}

async function runImport([from, path]: readonly string[], options: Options): Promise<number> {
  const { json, height, triangles, texture, covers } = options;
  if (!from) throw new Misused('Say which 3D file, or which folder of pictures, to import.');
  const origin = readOrigin(options);
  if (!existsSync(from)) throw new Misused(`There is nothing at ${from}.`);
  const isFolder = statSync(from).isDirectory();
  if (!isFolder && !/\.(glb|gltf)$/i.test(from)) throw new Misused('A 3D file must end in .glb or .gltf.');
  const name = options.name ?? basename(from, isFolder ? '' : extname(from));
  if (!/^\w[\w-]*$/.test(name)) throw new Misused(`"${name}" cannot be a name. Give one in letters, numbers and dashes, such as --name dining-chair.`);
  const pixels = texture === undefined ? null : readNumber(texture, 16, 8192, 'Give the most pixels a picture may be wide, such as --texture 1024.');
  const home = dirname((await checkFile(path, 'import it into')).file);
  if (isFolder) {
    const metres = readNumber(covers ?? '', 0.01, 100, 'Say how many metres one picture covers, such as --covers 2.4.');
    const { importTexture } = await import('../src/asset-pipeline/import-texture.ts');
    const { out, record, material } = await importTexture({ folder: from, home, name, ...origin, covers: metres, most: pixels });
    console.log(json ? JSON.stringify({ ok: true, out, ...record, material }, null, 2) : `Saved ${out}, ${(record.bytes / 1e6).toFixed(2)} MB. Add this to "materials" in home.json:\n${JSON.stringify(material, null, 2)}`);
    return 0;
  }
  const budget = { triangles: Math.floor(readNumber(triangles, 12, 1e7, 'Give the most triangles it may use, such as --triangles 20000.')), texture: pixels ?? 1024 };
  const real = height === undefined ? null : readNumber(height, 0.001, 20, 'Give the real height in metres, such as --height 0.9.');
  const [{ importModel }, { describeSize }] = await Promise.all([import('../src/asset-pipeline/import.ts'), import('../src/asset-pipeline/real-size.ts')]);
  const { record, out, warnings } = await importModel({ file: from, home, name, ...origin, height: real, budget });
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
