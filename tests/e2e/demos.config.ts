// Playwright config for the three generated demo sites (jeweller, clinic, shop).
// Builds the demos into apps/site/public/demos, then serves apps/site/public on 127.0.0.1:4330
// with the same strict CSP the generated sites ship with (packages/sitegen/scripts/serve.ts).
// Run: npx playwright test -c tests/e2e/demos.config.ts
import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const PORT = 4330;

export default defineConfig({
  testDir: '.',
  testMatch: 'demos.spec.ts',
  // Own folder so this run never wipes other suites' results (screenshots go to test-results/demos).
  outputDir: '../../test-results/demos-run',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `node packages/sitegen/src/build-demos.ts && node packages/sitegen/scripts/serve.ts apps/site/public ${PORT}`,
    cwd: repoRoot,
    url: `http://127.0.0.1:${PORT}/demos/jeweller/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe'
  }
});
