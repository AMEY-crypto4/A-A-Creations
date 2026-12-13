// Playwright config for Studio (apps/studio). Uses the system Chrome.
// Run:  npx playwright test -c tests/e2e/studio.config.ts            (every studio*.spec.ts)
//       npx playwright test -c tests/e2e/studio.config.ts studio-qr  (one spec)
// Parallel runs: give each its own STUDIO_E2E_PORT (default 4311) and STUDIO_E2E_DIST (build folder, default
// apps/studio/dist) so builds and servers do not collide.
// The web server builds Studio, then starts it on 127.0.0.1:4311 with a throwaway data folder and a copy of
// content/business.json under test-results/ (the real studio-data/ and content/ are never touched).
// Screenshots: test-results/studio/<step>-<width>.png
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));

// One data folder per run. Workers inherit the environment, so they all see the same folder.
if (!process.env.STUDIO_E2E_DIR) {
  const base = path.join(root, 'test-results', 'studio-e2e-data');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(path.join(base, 'run-'));
  copyFileSync(path.join(root, 'content', 'business.json'), path.join(dir, 'business.json'));
  process.env.STUDIO_E2E_DIR = dir;
}
const dir = process.env.STUDIO_E2E_DIR;
const port = process.env.STUDIO_E2E_PORT ?? '4311';
const dist = path.resolve(root, process.env.STUDIO_E2E_DIST ?? 'apps/studio/dist');

export default defineConfig({
  testDir: '.',
  testMatch: /studio(-[a-z0-9-]+)?\.spec\.ts$/,
  outputDir: `${root}test-results/studio/_output`,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    channel: 'chrome',
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 900 },
    trace: 'off',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000
  },
  webServer: {
    command: `npm run build -w @aa/studio -- --outDir "${dist}" --emptyOutDir && node apps/studio/server/main.ts`,
    url: `http://127.0.0.1:${port}/api/auth/status`,
    cwd: root,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      STUDIO_PORT: port,
      STUDIO_DIST_DIR: dist,
      STUDIO_DATA_DIR: path.join(dir, 'data'),
      STUDIO_BUSINESS_JSON: path.join(dir, 'business.json'),
      // studio-finder.spec.ts: OpenStreetMap stub on 4392, audited-website stub on 4393 (test-only allow-list).
      STUDIO_NOMINATIM_URL: 'http://127.0.0.1:4392/nominatim',
      STUDIO_OVERPASS_URL: 'http://127.0.0.1:4392/overpass',
      STUDIO_PLACES_URL: 'http://127.0.0.1:4392/places',
      STUDIO_AUDIT_TEST_ALLOW: '127.0.0.1:4393,[::1]:4393'
    },
    stdout: 'ignore',
    stderr: 'pipe'
  }
});
