// Runs each Studio e2e spec in its own Playwright process. Every spec starts with first-run setup on a
// fresh Studio, so they cannot share one server and data folder: studio.config.ts makes a new data
// folder for each process. Extra arguments are passed to Playwright (for example --headed).
// Usage: node tests/e2e/run-studio-specs.ts [playwright args]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const specs = readdirSync(here)
  .filter((f) => /^studio(-[a-z0-9-]+)?\.spec\.ts$/.test(f))
  .sort();

const failed: string[] = [];
for (const spec of specs) {
  const env = { ...process.env };
  delete env.STUDIO_E2E_DIR;
  console.log(`\n=== ${spec}`);
  // The file name is a regex filter: escape the dots so studio.spec.ts does not also match other specs.
  const filter = `[\\\\/]${spec.replace(/\./g, '\\.')}$`;
  const run = spawnSync('npx', ['playwright', 'test', '-c', 'tests/e2e/studio.config.ts', `"${filter}"`, ...process.argv.slice(2)], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: true
  });
  if (run.status !== 0) failed.push(spec);
}

if (failed.length > 0) {
  console.error(`\nStudio e2e failed: ${failed.join(', ')}`);
  process.exit(1);
}
console.log(`\nStudio e2e: all ${specs.length} specs passed.`);
