// Playwright config for the public site (apps/site). Uses the system Chrome.
// Build first, then run:  npm run build:site && npx playwright test -c tests/e2e/site.config.ts
// Screenshots: test-results/site/<page>-<width>.png
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: 'site.spec.ts',
  outputDir: `${root}test-results/site/_output`,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:4321',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npm run preview -w @aa/site',
    url: 'http://127.0.0.1:4321/',
    cwd: root,
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe'
  }
});
