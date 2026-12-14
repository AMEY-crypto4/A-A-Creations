// Shared helpers for the Studio tool specs (tests/e2e/studio-<tool>.spec.ts). Each spec runs against a fresh
// Studio with a throwaway data folder (see studio.config.ts), so it starts with firstRunSetup().
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createHmac } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const SHOTS = join(ROOT, 'test-results', 'studio');
mkdirSync(SHOTS, { recursive: true });
export const PASSWORD = 'correct horse battery staple 42';

function base32Decode(text: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text.replace(/[\s=-]/g, '').toUpperCase()) {
    const i = alphabet.indexOf(ch);
    if (i < 0) throw new Error(`Not base32: ${ch}`);
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 code for a 30-second step. */
export function totp(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const o = (h[h.length - 1] as number) & 15;
  const n = (((h[o] as number) & 127) << 24) | ((h[o + 1] as number) << 16) | ((h[o + 2] as number) << 8) | (h[o + 3] as number);
  return String(n % 1_000_000).padStart(6, '0');
}

export const stepNow = () => Math.floor(Date.now() / 30_000);

/** The visible workbench page (other tabs stay mounted but hidden). */
export const main = (page: Page): Locator => page.locator('.panel[data-active="true"]');

/** Collects console errors and page errors; check() fails if any appeared. */
export function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return problems;
}

/** No loading spinners, no serious/critical axe violations, a screenshot, no console errors. */
export async function check(page: Page, problems: string[], name: string): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.loading')).toHaveCount(0);
  // Let one-off motion (the panel fade-up after sign-in, hover and colour transitions) finish, so axe measures
  // colours at rest. Studio has no looping animation, so this always settles.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const width = page.viewportSize()?.width ?? 0;
  const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${name}@${width} ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(bad, 'serious or critical axe violations').toEqual([]);
  await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) });
  expect(problems, 'console errors').toEqual([]);
}

export async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

export async function toast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.locator('.toaster')).toContainText(text);
}

/** First-run setup (password, authenticator, recovery codes) on a fresh Studio; ends on Home. Returns the TOTP secret. */
export async function firstRunSetup(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel('Type it again').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  const secret = ((await page.getByTestId('totp-secret').textContent()) ?? '').replace(/\s/g, '');
  await page.getByLabel('Enter the 6-digit code the app shows').fill(totp(secret, stepNow()));
  await page.getByRole('button', { name: 'Verify and finish' }).click();
  await page.getByLabel('I have saved these codes').check();
  await page.getByRole('button', { name: 'Open Studio' }).click();
  await expect(main(page).getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
  return secret;
}
