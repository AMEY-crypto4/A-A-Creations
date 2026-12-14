// Site generator, end to end, on a fresh Studio with made-up data (example.com, +91 00000 0xxxx).
// Covers: a client, a new website from the jeweller template (prefilled from the client), catalogue CSV import with
// a row error, an item photo upload, save, a sandboxed preview at 375 and 1280 px, the zip download (index.html and
// HANDOVER.md inside) and the "Website" link on the client page, with axe and screenshots at 1280, 768 and 375 px.
// Screenshots: test-results/studio/sg-*.png
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import AxeBuilder from '@axe-core/playwright';
import { SHOTS, check, firstRunSetup, go, main, toast, watch } from './studio-helpers.ts';

const CLIENT = 'Example Gold House';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const CSV = [
  'code,name,category,price,mrp,description,image,badge,in_stock',
  'EX-101,Sample gold ring,Rings,,,"Plain band, sample item",ex-101.png,,yes',
  'EX-102,Sample gold chain,Chains,,,Sample item,,,yes',
  ',Row without a code,Rings,,,,,,yes'
].join('\r\n');

function idFromUrl(page: Page): number {
  const m = /\/(\d+)(?:\?|$)/.exec(new URL(page.url()).hash);
  if (!m) throw new Error(`No id in ${page.url()}`);
  return Number(m[1]);
}

async function noSideScroll(page: Page, name: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    // The page itself, and the visible workbench panel (its own scroll container).
    const panel = document.querySelector('.panel[data-active="true"]');
    const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return Math.max(doc, panel ? panel.scrollWidth - panel.clientWidth : 0);
  });
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(1);
}

/**
 * check() without waitForLoadState('networkidle'): once the sandboxed (opaque-origin) preview frame has been
 * attached, Playwright never reports network idle for the page again, even with no request open and after the
 * frame is gone. So wait for the frame's heading (when it is shown) instead.
 */
async function checkNoIdle(page: Page, problems: string[], name: string, frame = true): Promise<void> {
  if (frame) await expect(page.frameLocator('[data-testid="sg-preview-frame"]').locator('h1')).toBeVisible();
  await expect(page.locator('.loading')).toHaveCount(0);
  // Colours at rest: let one-off Studio motion finish first (as check() does).
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const width = page.viewportSize()?.width ?? 0;
  const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // No CSSOM preload: axe would fetch the frame's stylesheet, which the preview CSP (connect-src none) blocks.
    .options({ preload: false })
    .analyze();
  const bad = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${name}@${width} ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(bad, 'serious or critical axe violations').toEqual([]);
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  expect(problems, 'console errors').toEqual([]);
}

test.describe.configure({ mode: 'serial' });

test('Site generator: template, CSV, photo, preview and zip at 1280, 768 and 375 px', async ({ page }) => {
  const problems = watch(page);
  let clientId = 0;
  await firstRunSetup(page);

  await test.step('a client, then a website from the jeweller template', async () => {
    await go(page, '#/clients/new');
    let m = main(page);
    await m.getByLabel('Business name').fill(CLIENT);
    await m.getByLabel('Contact person').fill('Sample Owner');
    await m.getByLabel('Phone / WhatsApp').fill('+91 00000 01234');
    await m.getByLabel('Email').fill('owner@example.com');
    await m.getByLabel('City / area').fill('Borivali, Mumbai');
    await m.getByRole('button', { name: 'Save client' }).click();
    await toast(page, 'Client added.');
    clientId = idFromUrl(page);

    await main(page).getByRole('link', { name: 'New website' }).click();
    // Wait for the New website tab before reading its fields (the client page has "Client ..." labels too).
    await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('New website');
    m = main(page);
    await expect(m.getByLabel(/^Client/)).toHaveValue(String(clientId));
    await m.getByRole('radio', { name: /Jeweller/ }).check();
    await check(page, problems, 'sg-new');
    await m.getByRole('button', { name: 'Create website' }).click();
    m = main(page);
    await expect(m.getByRole('heading', { level: 1 })).toContainText(CLIENT);
    await expect(m.getByLabel('Business name')).toHaveValue(CLIENT);
    await expect(m.getByLabel('WhatsApp number')).toHaveValue('910000001234');
    await check(page, problems, 'sg-editor');
  });

  await test.step('catalogue CSV import shows the bad row and imports the good ones', async () => {
    const m = main(page);
    await m.getByTestId('sg-tab-catalogue').click();
    await m.getByTestId('csv-file').setInputFiles({ name: 'catalogue.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    const result = m.getByTestId('csv-result');
    await expect(result).toContainText('2 item(s) ready, 1 row(s) skipped');
    await expect(result).toContainText('Row 4');
    await expect(result).toContainText('ex-101.png');
    await check(page, problems, 'sg-csv');
    await result.getByRole('button', { name: 'Replace all items' }).click();
    await expect(m.getByLabel('Name (item 1)')).toHaveValue('Sample gold ring');
    await expect(m.getByLabel('Name (item 2)')).toHaveValue('Sample gold chain');
  });

  await test.step('an item photo upload, then save', async () => {
    const m = main(page);
    await m.getByTestId('upload-catalogue').first().setInputFiles({ name: 'ex-101.png', mimeType: 'image/png', buffer: PNG });
    await expect(m.getByLabel('Photo (item 1)')).toHaveValue('images/ex-101.png');
    await m.getByTestId('sg-save').click();
    await toast(page, /Saved as version 2|Draft saved/);
    await expect(m.getByTestId('sg-errors')).toHaveCount(0);
  });

  await test.step('sandboxed preview at 375 and 1280 px with the build report and checklist', async () => {
    const m = main(page);
    await m.getByTestId('sg-tab-preview').click();
    await m.getByTestId('sg-build-preview').click();
    const frameEl = m.getByTestId('sg-preview-frame');
    await expect(frameEl).toBeVisible();
    await expect(frameEl).toHaveAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    const frame = page.frameLocator('[data-testid="sg-preview-frame"]');
    await expect(frame.locator('h1')).toBeVisible();
    await expect(frame.locator('body')).toContainText(CLIENT);
    await expect(m.getByTestId('sg-report')).toContainText('pages');
    await expect(m.getByTestId('sg-checklist')).toContainText('Before launch');
    await checkNoIdle(page, problems, 'sg-preview-375');
    await m.getByTestId('sg-width-1280').click();
    await expect(frameEl).toHaveAttribute('title', /1280 pixels/);
    await checkNoIdle(page, problems, 'sg-preview-1280');
  });

  await test.step('zip download contains the site and HANDOVER.md', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), main(page).getByTestId('sg-zip').click()]);
    expect(dl.suggestedFilename()).toMatch(/^example-gold-house-website-\d{8}\.zip$/);
    const files = unzipSync(new Uint8Array(readFileSync(await dl.path())));
    expect(Object.keys(files)).toContain('index.html');
    expect(Object.keys(files)).toContain('images/ex-101.png');
    const handover = strFromU8(files['HANDOVER.md'] ?? new Uint8Array());
    expect(handover).toContain('app.netlify.com/drop');
    expect(strFromU8(files['index.html'] ?? new Uint8Array())).toContain(CLIENT);
  });

  await test.step('client page links to the website; layouts at 768 and 375 px', async () => {
    await go(page, `#/clients/${clientId}`);
    await expect(main(page).getByRole('link', { name: /^Website/ })).toBeVisible();
    for (const width of [768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await main(page).getByRole('link', { name: /^Website/ }).click();
      const m = main(page);
      await expect(m.getByRole('heading', { level: 1 })).toContainText(CLIENT);
      await m.getByTestId('sg-tab-business').click();
      await noSideScroll(page, `editor@${width}`);
      await expect(m.getByLabel('Business name')).toHaveValue(CLIENT);
      await checkNoIdle(page, problems, 'sg-editor', false);
      await m.getByTestId('sg-tab-catalogue').click();
      await noSideScroll(page, `catalogue@${width}`);
      await expect(m.getByLabel('Name (item 1)')).toHaveValue('Sample gold ring');
      await checkNoIdle(page, problems, 'sg-catalogue', false);
      await m.getByTestId('sg-tab-preview').click();
      await m.getByTestId('sg-build-preview').click();
      await expect(m.getByTestId('sg-preview-frame')).toBeVisible();
      await noSideScroll(page, `preview@${width}`);
      await checkNoIdle(page, problems, 'sg-preview');
      await go(page, `#/clients/${clientId}`);
    }
  });
});
