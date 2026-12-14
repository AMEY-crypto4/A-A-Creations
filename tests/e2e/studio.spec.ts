// End-to-end walk through Studio (apps/studio) against the built app on 127.0.0.1:4311 with a throwaway
// data folder (see studio.config.ts): first-run setup with a real TOTP code, sign out and in, leads (add,
// log contact, playbook CSV and vCard import), the Today list and the follow-up calendar, convert to client,
// pipeline, quote from the price list, accept, deposit invoice, payment, print view, project from a
// checklist, business profile (Udyam) and a backup. Every page is checked at 1280, 768 and 375 px for console
// errors and serious/critical axe violations, and screenshotted to test-results/studio/.
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createHmac } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SHOTS = join(ROOT, 'test-results', 'studio');
mkdirSync(SHOTS, { recursive: true });
const E2E_DIR = process.env.STUDIO_E2E_DIR ?? '';
const PASSWORD = 'correct horse battery staple 42';

// ------------------------------------------------------------------------------------------- TOTP (RFC 6238)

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

function totp(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const o = (h[h.length - 1] as number) & 15;
  const n = (((h[o] as number) & 127) << 24) | ((h[o + 1] as number) << 16) | ((h[o + 2] as number) << 8) | (h[o + 3] as number);
  return String(n % 1_000_000).padStart(6, '0');
}

const stepNow = () => Math.floor(Date.now() / 30_000);

// ------------------------------------------------------------------------------------------- helpers

function isoDay(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The visible workbench page (other tabs stay mounted but hidden). */
const main = (page: Page): Locator => page.locator('.panel[data-active="true"]');

const problems: string[] = [];

function watch(page: Page): void {
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
}

async function check(page: Page, name: string): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.loading')).toHaveCount(0);
  // Let one-off motion (the panel fade-up after sign-in, hover and colour transitions) finish, so axe measures
  // colours at rest. Studio has no looping animation, so this always settles.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const width = page.viewportSize()?.width ?? 0;
  // Cast: @axe-core/playwright is typed against a different playwright-core copy in node_modules.
  const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${name}@${width} ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(bad, 'serious or critical axe violations').toEqual([]);
  await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) });
  expect(problems, 'console errors').toEqual([]);
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

async function toast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.locator('.toaster')).toContainText(text);
}

/** Current route id, e.g. "/clients/3" -> 3. */
function idFromUrl(page: Page): number {
  const m = /\/(\d+)(?:\/print)?(?:\?|$)/.exec(new URL(page.url()).hash);
  if (!m) throw new Error(`No id in ${page.url()}`);
  return Number(m[1]);
}

// ------------------------------------------------------------------------------------------- the walk

test.describe.configure({ mode: 'serial' });

test('Studio: the whole business flow, at 1280, 768 and 375 px', async ({ page }) => {
  // About 60 pages with axe and a screenshot each, at three widths: more than the 5-minute default on a busy machine.
  test.setTimeout(600_000);
  watch(page);
  const ids: Record<string, number> = {};
  let secret = '';

  await test.step('first-run setup with password, authenticator and recovery codes', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByLabel('Type it again').fill(PASSWORD);
    await check(page, '01-setup-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    const secretText = await page.getByTestId('totp-secret').textContent();
    secret = (secretText ?? '').replace(/\s/g, '');
    expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
    await check(page, '02-setup-authenticator');
    await page.getByLabel('Enter the 6-digit code the app shows').fill(totp(secret, stepNow()));
    await page.getByRole('button', { name: 'Verify and finish' }).click();
    await expect(page.getByTestId('recovery-codes')).toBeVisible();
    await check(page, '03-setup-recovery-codes');
    await page.getByLabel('I have saved these codes').check();
    await page.getByRole('button', { name: 'Open Studio' }).click();
    await expect(main(page).getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
  });

  await test.step('sign out and sign in again', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.getByLabel(/^Password/).fill(PASSWORD);
    // The setup code's time step cannot be used again; the next step is inside the allowed window.
    await page.getByLabel('6-digit code').fill(totp(secret, stepNow() + 1));
    await check(page, '04-sign-in');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(main(page).getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
    await check(page, '05-home-empty');
  });

  await test.step('add a lead and log the first contact', async () => {
    await page.getByTestId('nav-leads').click();
    await expect(main(page).getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
    await main(page).getByRole('link', { name: 'New lead' }).first().click();
    const m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'New lead' })).toBeVisible();
    await m.getByLabel('Business name').fill('Shree Ganesh Jewellers');
    await m.getByLabel('Contact person').fill('Rakesh Soni');
    await m.getByLabel('Phone / WhatsApp').fill('+91 90000 11223');
    await m.getByLabel('City / area').fill('Zaveri Bazaar, Mumbai');
    await m.getByLabel('Industry').selectOption('jewellers');
    await m.getByLabel('Priority').selectOption('hot');
    await m.getByLabel('Tags').fill('Retail, walk-in');
    await check(page, '06-lead-new');
    await m.getByRole('button', { name: 'Save lead' }).click();
    await expect(main(page).getByRole('heading', { level: 1, name: 'Shree Ganesh Jewellers' })).toBeVisible();
    ids.lead = idFromUrl(page);

    await main(page).getByRole('button', { name: 'Log contact' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Channel').selectOption('visit');
    await dialog.getByLabel('Outcome').selectOption('interested');
    await dialog.getByLabel('Note').fill('Met the owner; wants a catalogue site');
    await dialog.getByLabel('They agreed to receive WhatsApp messages').check();
    await expect(dialog.getByTestId('cadence-note')).toContainText('Day 0');
    await expect(dialog.getByLabel('Next follow-up')).toHaveValue(isoDay(2));
    await check(page, '07-log-contact');
    await dialog.getByRole('button', { name: 'Save contact' }).click();
    await toast(page, 'Contact with Shree Ganesh Jewellers logged.');
    await expect(main(page).getByTestId('lead-contact-count')).toHaveText('1');
    await expect(main(page).locator('.timeline')).toContainText('Visit · Interested: Met the owner');
    await check(page, '08-lead-detail');
  });

  await test.step('import the playbook CSV and a vCard from the phone', async () => {
    await go(page, '#/leads/import');
    const m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'Import leads' })).toBeVisible();
    const csv = [
      'business_name,contact_name,phone,email,city,industry,source,status,notes,website,instagram,follow_up_date',
      `Mehta Gold House,Anil Mehta,+91 90000 22334,,Borivali,jewellers,walk-in,contacted,SEG=retail | TOOL=web | WA-CONSENT=${isoDay(-3)},,,${isoDay(-1)}`,
      'Kanak Chains,,+91 90000 33445,,Thane,jewellers,referral,new,SEG=wholesale-mfg,,,',
      'Example Placeholder,Fake Person,0000000000,,Mumbai,jewellers,other,audit sent,FAKE EXAMPLE ROW,,,'
    ].join('\n');
    await m.locator('#csv-file').setInputFiles({ name: 'LEADS-TEMPLATE.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
    await m.getByRole('button', { name: 'Preview' }).click();
    await expect(m.getByText('3 rows in the file')).toBeVisible();
    await expect(m.getByText('Phone dropped (placeholder number).')).toBeVisible();
    await check(page, '09-import-preview');
    await m.getByRole('button', { name: /Import 3 rows/ }).click();
    await expect(m.getByText('Import finished')).toBeVisible();
    await expect(m.getByText('3 new leads added')).toBeVisible();

    await m.getByRole('button', { name: 'Import another file' }).click();
    const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Pooja Shah', 'ORG:Shah Diamonds', 'TEL;TYPE=CELL:+91 90000 44556', 'END:VCARD'].join('\r\n');
    await m.getByLabel('Or paste CSV or vCard text').fill(vcf);
    await m.getByRole('button', { name: 'Preview' }).click();
    await expect(m.getByText('Phone contacts (vCard)')).toBeVisible();
    await m.getByRole('button', { name: /Import 1 row/ }).click();
    await expect(m.getByText('1 new lead added')).toBeVisible();
  });

  await test.step('Today: follow-ups due and new leads, WhatsApp + Log contact per row, calendar export', async () => {
    await page.getByTestId('nav-home').click();
    const m = main(page);
    const due = m.getByRole('list', { name: 'Follow-ups due' });
    await expect(due).toContainText('Mehta Gold House');
    const row = due.locator('li', { hasText: 'Mehta Gold House' });
    await expect(row.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/919000022334\?text=/);
    const fresh = m.getByRole('list', { name: 'New leads to contact' });
    await expect(fresh).toContainText('Kanak Chains');
    await expect(fresh).toContainText('Shah Diamonds');
    await check(page, '10-home-today');

    await row.getByRole('button', { name: 'Log contact with Mehta Gold House' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Outcome').selectOption('no_reply');
    await expect(dialog.getByTestId('cadence-note')).toContainText('Day 0');
    await dialog.getByRole('button', { name: 'Save contact' }).click();
    await toast(page, 'Contact with Mehta Gold House logged.');
    await expect(m.getByRole('list', { name: 'Follow-ups due' })).toHaveCount(0);

    const [download] = await Promise.all([page.waitForEvent('download'), m.getByRole('button', { name: 'Export follow-ups (.ics)' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^follow-ups-\d{4}-\d{2}-\d{2}\.ics$/);
    const ics = readFileSync((await download.path()) as string, 'utf8');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Follow up: Shree Ganesh Jewellers');
    expect(ics).toContain('BEGIN:VALARM');
  });

  await test.step('convert the lead to a client; its history moves along', async () => {
    await go(page, `#/leads/${ids.lead}`);
    await main(page).getByRole('button', { name: 'Convert to client' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Convert to client' }).click();
    await expect(main(page).locator('.page-header .eyebrow')).toHaveText('Client');
    ids.client = idFromUrl(page);
    await expect(main(page).locator('.timeline')).toContainText('Visit · Interested: Met the owner');
    await expect(main(page).getByTestId('client-contact-summary')).toContainText('1 contact');
    await check(page, '11-client');
  });

  await test.step('move the client along the pipeline', async () => {
    await page.getByTestId('nav-pipeline').click();
    const card = main(page).getByTestId(`card-${ids.client}`);
    await expect(main(page).locator('[data-stage="lead"]')).toContainText('Shree Ganesh Jewellers');
    await card.getByRole('button', { name: 'Move Shree Ganesh Jewellers forward to Audit sent' }).click();
    await expect(main(page).locator('[data-stage="audit_sent"]')).toContainText('Shree Ganesh Jewellers');
    await check(page, '12-pipeline');
  });

  await test.step('quote from the price list, accept, deposit invoice, payment, print', async () => {
    await go(page, `#/quotes/new?client=${ids.client}`);
    let m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'New quote' })).toBeVisible();
    await expect(m.getByLabel(/^Client/)).toHaveValue(String(ids.client));
    await m.getByLabel(/^Title/).fill('Catalogue website');
    await m.getByLabel('Website package').selectOption('starter');
    await m.getByRole('button', { name: /^Add \d+ to lines$/ }).click();
    await expect(m.getByTestId('doc-total')).toContainText('₹');
    await check(page, '13-quote-new');
    await m.getByRole('button', { name: 'Save draft' }).click();
    m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: /^AA-Q-/ })).toBeVisible();
    ids.quote = idFromUrl(page);
    await m.getByRole('button', { name: 'Mark as sent' }).click();
    await toast(page, 'Quote sent.');
    await m.getByRole('button', { name: 'Mark accepted' }).click();
    await toast(page, 'Quote accepted.');
    await check(page, '14-quote-accepted');
    await m.getByRole('button', { name: /Create 50% deposit invoice/ }).click();

    m = main(page);
    await expect(m.locator('.page-header .eyebrow')).toContainText(/invoice/i);
    ids.invoice = idFromUrl(page);
    await m.getByRole('button', { name: 'Issue invoice' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Issue invoice' }).click();
    await toast(page, /Invoice AA-INV-.* issued\./);
    const pay = m.getByRole('form', { name: 'Record a payment' });
    await expect(pay.getByLabel('Amount (₹)')).not.toHaveValue('');
    await pay.getByLabel('Method').selectOption('upi');
    await pay.getByLabel('Reference (last 4 only)').fill('4321');
    await pay.getByRole('button', { name: 'Record payment' }).click();
    await toast(page, /Payment of ₹.* recorded\./);
    await expect(m.locator('.page-header')).toContainText('Paid');
    await check(page, '15-invoice-paid');

    await m.getByRole('link', { name: /Print/ }).first().click();
    m = main(page);
    await expect(m.getByTestId('amount-in-words')).toBeVisible();
    await expect(m.getByTestId('amount-in-words')).toContainText(/Rupees .* Only/i);
    await check(page, '16-invoice-print');
  });

  await test.step('quote and invoice print light: white page, ink text, no app chrome, no glow', async () => {
    for (const [name, hash] of [
      ['16a-quote-print-media', `#/quotes/${ids.quote}/print`],
      ['16b-invoice-print-media', `#/invoices/${ids.invoice}/print`]
    ] as const) {
      await go(page, hash);
      await expect(main(page).locator('.sheet')).toBeVisible();
      await page.emulateMedia({ media: 'print' });
      const look = await page.evaluate(() => {
        const sheet = document.querySelector('.panel[data-active="true"] .sheet') as HTMLElement;
        return {
          body: getComputedStyle(document.body).backgroundColor,
          html: getComputedStyle(document.documentElement).backgroundColor,
          glow: getComputedStyle(document.body, '::before').display,
          scheme: getComputedStyle(document.documentElement).colorScheme,
          sheetBg: getComputedStyle(sheet).backgroundColor,
          sheetInk: getComputedStyle(sheet).color,
          chrome: ['.titlebar', '.sidebar', '.tabbar', '.statusbar'].map((s) => getComputedStyle(document.querySelector(s) as HTMLElement).display)
        };
      });
      expect(look.body).toBe('rgb(255, 255, 255)');
      expect(look.html).toBe('rgb(255, 255, 255)');
      expect(look.glow).toBe('none');
      expect(look.scheme).toBe('light');
      expect(look.sheetBg).toBe('rgb(255, 255, 255)');
      expect(look.sheetInk).toBe('rgb(20, 22, 31)');
      expect(look.chrome).toEqual(['none', 'none', 'none', 'none']);
      await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
      await page.emulateMedia({ media: 'screen' });
    }
  });

  await test.step('project from a checklist template', async () => {
    await go(page, `#/projects/new?client=${ids.client}&quote=${ids.quote}`);
    const m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'New project' })).toBeVisible();
    await expect(m.getByLabel('Accepted quote')).toHaveValue(String(ids.quote));
    await m.getByLabel('Project type').selectOption('catalogue_site');
    await m.getByLabel('Checklist').selectOption('website-build');
    await check(page, '17-project-new');
    await m.getByRole('button', { name: 'Create project' }).click();
    const p = main(page);
    await expect(p.locator('.page-header .eyebrow')).toHaveText('Project');
    ids.project = idFromUrl(page);
    const progress = p.getByTestId('project-progress');
    await expect(progress).toHaveText(/^0 of \d+ done$/);
    await p.locator('.task input[type="checkbox"]').first().check();
    await expect(progress).toHaveText(/^1 of \d+ done$/);
    await check(page, '18-project');
  });

  await test.step('business profile: add the Udyam number', async () => {
    await page.getByTestId('nav-profile').click();
    const m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'Business profile' })).toBeVisible();
    const udyam = m.getByLabel(/^Udyam registration number/);
    await udyam.fill('UDYAM-MH-18-0012345');
    await m.getByRole('button', { name: 'Save public details' }).click();
    await toast(page, /Saved 1 change to business\.json/);
    await expect(m.getByText('Rebuild the website to publish these changes')).toBeVisible();
    const saved = JSON.parse(readFileSync(join(E2E_DIR, 'business.json'), 'utf8')) as { legal: { udyamNumber: string } };
    expect(saved.legal.udyamNumber).toBe('UDYAM-MH-18-0012345');
    await check(page, '19-profile');
  });

  await test.step('back up the database', async () => {
    await page.getByTestId('nav-settings').click();
    const m = main(page);
    await m.getByTestId('settings-backups').click();
    await expect(m.getByRole('heading', { name: 'Backups' })).toBeVisible();
    const before = await m.getByTestId('backups-table').locator('tbody tr').count().catch(() => 0);
    await m.getByRole('button', { name: 'Back up now' }).click();
    await toast(page, /Backup saved: studio-\d{8}-\d{6}/);
    await expect(m.getByTestId('backups-table').locator('tbody tr')).toHaveCount(before + 1);
    await check(page, '20-settings-backups');
    await m.getByTestId('settings-audit').click();
    await expect(m.getByRole('table', { name: 'Audit log entries' }).or(m.locator('table.audit'))).toContainText('backup create');
    await check(page, '21-settings-audit');
  });

  await test.step('every page again at 768 px', async () => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const pages: Array<[string, string, string]> = [
      ['30-home', '#/', 'Today'],
      ['31-leads', '#/leads', 'Leads'],
      ['32-lead', `#/leads/${ids.lead}`, 'Shree Ganesh Jewellers'],
      ['33-client', `#/clients/${ids.client}`, 'Shree Ganesh Jewellers'],
      ['34-pipeline', '#/pipeline', 'Pipeline'],
      ['35-quote', `#/quotes/${ids.quote}`, 'AA-Q-'],
      ['36-invoice', `#/invoices/${ids.invoice}`, 'AA-INV-'],
      ['37-invoice-print', `#/invoices/${ids.invoice}/print`, 'Amount in words'],
      ['38-project', `#/projects/${ids.project}`, 'Checklist'],
      ['39-profile', '#/profile', 'Business profile'],
      ['40-pricing', '#/pricing', 'Price list and margins'],
      ['41-settings', '#/settings', 'Settings'],
      ['42-import', '#/leads/import', 'Import leads'],
      ['43-logo', '#/tools/logo', 'Saved brand kits']
    ];
    for (const [name, hash, text] of pages) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      await check(page, name);
    }

    // Phone width: same pages, plus no sideways scrolling of the page or the workbench panel.
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [name, hash, text] of pages) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      const overflow = await page.evaluate(() => {
        // The page itself, and the visible workbench panel (its own scroll container).
        const panel = document.querySelector('.panel[data-active="true"]');
        const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        return Math.max(doc, panel ? panel.scrollWidth - panel.clientWidth : 0);
      });
      expect(overflow, `${name} scrolls sideways at 375 px`).toBeLessThanOrEqual(1);
      await check(page, name.replace(/^(\d+)/, (n) => String(Number(n) + 30)));
    }
  });

  await test.step('remaining pages at 1280 px', async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const [name, hash, text] of [
      ['50-leads', '#/leads', 'Leads'],
      ['51-clients', '#/clients', 'Clients'],
      ['52-quotes', '#/quotes', 'Quotes'],
      ['53-invoices', '#/invoices', 'Invoices'],
      ['54-projects', '#/projects', 'Projects'],
      ['55-pricing', '#/pricing', 'Price list and margins'],
      ['56-logo', '#/tools/logo', 'Saved brand kits']
    ] as const) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      await check(page, name);
    }
  });
});
