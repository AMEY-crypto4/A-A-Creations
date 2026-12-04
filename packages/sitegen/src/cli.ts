// npm run sitegen -- <spec.json> [--out <dir>] [--zip] [--mode preview|production] [--assets <dir>] [--clean]
// Exit codes: 0 ok, 1 invalid spec or build error, 2 bad command line.
import { readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { generateSiteWithReport } from './generate.ts';
import { writeSite, zipSite } from './output.ts';
import { validateSpec } from './validate.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** True when `dir` is `other` or one of its parent folders (so emptying `dir` would delete `other`). */
function containsOrIs(dir: string, other: string): boolean {
  const r = relative(dir, other);
  return r === '' || (!r.startsWith('..') && !isAbsolute(r));
}

const USAGE = `Usage: npm run sitegen -- <spec.json> [options]

Options:
  --out <dir>        Output folder (default: studio-data/sites/<slug>/)
  --zip              Also write <out>.zip
  --mode <mode>      preview (default, noindex) or production (needs seo.siteUrl)
  --assets <dir>     Folder that image paths are relative to (default: the spec's folder)
  --clean            Empty a custom --out folder first (the default folder is always cleaned)
  --help             Show this help`;

interface Args {
  spec?: string;
  out?: string;
  zip: boolean;
  mode: 'preview' | 'production';
  assets?: string;
  clean: boolean;
}

function parseArgs(argv: string[]): Args | string {
  const args: Args = { zip: false, mode: 'preview', clean: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    const next = () => {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    try {
      if (a === '--help' || a === '-h') return 'help';
      else if (a === '--out') args.out = next();
      else if (a === '--zip') args.zip = true;
      else if (a === '--clean') args.clean = true;
      else if (a === '--assets') args.assets = next();
      else if (a === '--mode') {
        const m = next();
        if (m !== 'preview' && m !== 'production') return `--mode must be preview or production (got "${m}")`;
        args.mode = m;
      } else if (a.startsWith('--')) return `Unknown option ${a}`;
      else if (!args.spec) args.spec = a;
      else return `Unexpected argument "${a}"`;
    } catch (e) {
      return (e as Error).message;
    }
  }
  if (!args.spec) return 'Missing <spec.json>';
  return args;
}

async function isEmptyDir(dir: string): Promise<boolean> {
  try {
    return (await readdir(dir)).length === 0;
  } catch {
    return true;
  }
}

export async function main(argv: string[]): Promise<number> {
  const parsed = parseArgs(argv);
  if (parsed === 'help') {
    console.log(USAGE);
    return 0;
  }
  if (typeof parsed === 'string') {
    console.error(`Error: ${parsed}\n\n${USAGE}`);
    return 2;
  }
  const specPath = resolve(parsed.spec ?? '');
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(specPath, 'utf8'));
  } catch (e) {
    console.error(`Error: cannot read ${specPath}: ${(e as Error).message}`);
    return 1;
  }
  const v = validateSpec(raw);
  if (!v.ok) {
    console.error(`Error: ${specPath} is not a valid site spec:\n  - ${v.errors.join('\n  - ')}`);
    return 1;
  }
  const isDefaultOut = !parsed.out;
  const out = resolve(parsed.out ?? join(repoRoot, 'studio-data', 'sites', v.spec.slug));
  const protectedDirs = [repoRoot, process.cwd(), homedir(), dirname(specPath), ...(parsed.assets ? [resolve(parsed.assets)] : [])];
  if (out === resolve('/') || protectedDirs.some((d) => containsOrIs(out, d))) {
    console.error(`Error: refusing to write into ${out}; choose a dedicated output folder`);
    return 2;
  }
  if (!isDefaultOut && !parsed.clean && !(await isEmptyDir(out))) {
    console.error(`Error: ${out} is not empty. Pass --clean to replace its contents, or choose another --out folder.`);
    return 2;
  }
  const assetsDir = parsed.assets ? resolve(parsed.assets) : dirname(specPath);
  try {
    const report = await generateSiteWithReport(v.spec, { mode: parsed.mode, assetsDir });
    await rm(out, { recursive: true, force: true });
    await writeSite(report.files, out);
    console.log(`Built ${v.spec.slug} (${parsed.mode}): ${report.files.length} files -> ${out}`);
    if (parsed.zip) {
      const zipPath = `${out.replace(/[\\/]+$/, '')}.zip`;
      await mkdir(dirname(zipPath), { recursive: true });
      await writeFile(zipPath, zipSite(report.files));
      console.log(`Zip: ${zipPath}`);
    }
    for (const w of report.warnings) console.warn(`Warning: ${w}`);
    return 0;
  } catch (e) {
    console.error(`Error: ${(e as Error).message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
