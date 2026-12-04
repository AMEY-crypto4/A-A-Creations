// npm run demos: validates demos/*.json and writes apps/site/public/demos/<slug>/.
// Each output folder is emptied first. Handover-only files (README, hosting config, CSV) are
// left out because the demos are served by the A&A site, whose own headers apply.
import { readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSiteWithReport } from './generate.ts';
import { writeSite } from './output.ts';
import { validateSpec } from './validate.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const DEMOS = ['jeweller', 'clinic', 'shop'];
const SKIP = new Set(['README.txt', '_headers', 'netlify.toml', 'catalogue.csv', 'robots.txt', 'sitemap.xml']);

export async function buildDemos(outRoot = join(repoRoot, 'apps/site/public/demos')): Promise<void> {
  let failed = false;
  for (const name of DEMOS) {
    const specPath = join(repoRoot, 'demos', `${name}.json`);
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(specPath, 'utf8'));
    } catch (e) {
      console.error(`x ${name}: cannot read ${specPath}: ${(e as Error).message}`);
      failed = true;
      continue;
    }
    const v = validateSpec(raw);
    if (!v.ok) {
      console.error(`x ${name}: invalid spec\n  - ${v.errors.join('\n  - ')}`);
      failed = true;
      continue;
    }
    if (v.spec.demo !== true || v.spec.slug !== name) {
      console.error(`x ${name}: demo specs must have "demo": true and "slug": "${name}"`);
      failed = true;
      continue;
    }
    const report = await generateSiteWithReport(v.spec, { mode: 'preview', assetsDir: join(repoRoot, 'demos', 'assets') });
    const files = report.files.filter((f) => !SKIP.has(f.path));
    const out = join(outRoot, name);
    await rm(out, { recursive: true, force: true });
    await writeSite(files, out);
    const bytes = files.reduce((n, f) => n + (typeof f.content === 'string' ? Buffer.byteLength(f.content) : f.content.byteLength), 0);
    console.log(`ok ${name}: ${files.length} files, ${(bytes / 1024).toFixed(0)} KB -> ${out}`);
    for (const w of report.warnings) console.log(`   warning: ${w}`);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildDemos().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
