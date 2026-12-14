// Compliance centre and Proposals & agreements, end to end, on a fresh Studio with made-up data (example.com,
// +91 00000 0xxxx numbers). Covers: a client and a quote, a proposal from the quote, its print view, the service
// agreement and its print view, acceptance (typed name + date + "I agree"), a rights request from logging to
// closing, an incident with live notice clocks, a retention dry run and a printable DPA, at 1280, 768 and 375 px.
// Screenshots: test-results/studio/cp-*.png
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, firstRunSetup, go, main, toast, watch } from './studio-helpers.ts';

const CLIENT = 'Example Dental Care';
const EMAIL = 'owner@example.com';

/** Current route id, e.g. "#/tools/proposals/3" -> 3. */
function idFromUrl(page: Page): number {
  const m = /\/(\d+)(?:\/print)?(?:\?|$)/.exec(new URL(page.url()).hash);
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

test.describe.configure({ mode: 'serial' });

test('Compliance centre and proposals: the whole flow at 1280, 768 and 375 px', async ({ page }) => {
  const problems = watch(page);
  const ids: Record<string, number> = {};
  await firstRunSetup(page);

  await test.step('a client and a sent quote', async () => {
    await go(page, '#/clients/new');
    let m = main(page);
    await m.getByLabel('Business name').fill(CLIENT);
    await m.getByLabel('Contact person').fill('Sample Owner');
    await m.getByLabel('Phone / WhatsApp').fill('+91 00000 01234');
    await m.getByLabel('Email').fill(EMAIL);
    await m.getByLabel('City / area').fill('Andheri, Mumbai');
    await m.getByRole('button', { name: 'Save client' }).click();
    await toast(page, 'Client added.');
    ids.client = idFromUrl(page);

    await go(page, `#/quotes/new?client=${ids.client}`);
    m = main(page);
    await expect(m.getByLabel(/^Client/)).toHaveValue(String(ids.client));
    await m.getByLabel(/^Title/).fill('Clinic website');
    await m.getByLabel('Website package').selectOption('starter');
    await m.getByRole('button', { name: /^Add \d+ to lines$/ }).click();
    await m.getByRole('button', { name: 'Save draft' }).click();
    m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: /^AA-Q-/ })).toBeVisible();
    ids.quote = idFromUrl(page);
    await m.getByRole('button', { name: 'Mark as sent' }).click();
    await toast(page, 'Quote sent.');
  });

  await test.step('a proposal from the quote, sent, and its print view', async () => {
    await main(page).getByRole('link', { name: 'Proposal', exact: true }).click();
    let m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: 'New proposal' })).toBeVisible();
    await expect(m.getByLabel('Quote (sets the price)')).toHaveValue(String(ids.quote));
    await expect(m.getByTestId('proposal-total')).toContainText('₹');
    await expect(m.getByTestId('proposal-deposit')).toContainText('₹');
    await m.getByLabel("The client's problem, in their words").fill('Patients cannot find our timings or book online.');
    await check(page, problems, 'cp-01-proposal-new');
    await m.getByTestId('proposal-create').click();
    await toast(page, /Proposal AA-P-\d+ saved as a draft/);
    m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: /^AA-P-/ })).toBeVisible();
    ids.proposal = idFromUrl(page);
    await m.getByTestId('proposal-status-sent').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Mark sent' }).click();
    await toast(page, 'Proposal marked sent.');
    await check(page, problems, 'cp-02-proposal');

    await go(page, `#/tools/proposals/${ids.proposal}/print`);
    const sheet = main(page).getByTestId('proposal-sheet');
    await expect(sheet).toContainText('Patients cannot find our timings');
    await expect(sheet).toContainText('Deposit (50%) to start');
    await expect(sheet).toContainText('Not included');
    await check(page, problems, 'cp-03-proposal-print');
  });

  await test.step('the service agreement, its print view and acceptance', async () => {
    await go(page, `#/tools/proposals/${ids.proposal}`);
    await main(page).getByTestId('proposal-agreement').click();
    let m = main(page);
    await expect(m.getByRole('heading', { level: 1, name: /^AA-SA-/ })).toBeVisible();
    ids.agreement = idFromUrl(page);
    const clauses = m.getByTestId('agreement-clauses');
    await expect(clauses).toContainText('Governing law');
    await expect(clauses).toContainText('Mumbai');
    await expect(clauses).toContainText('Data protection');
    await m.getByTestId('agreement-sent').click();
    await toast(page, 'Agreement marked sent.');
    await check(page, problems, 'cp-04-agreement');

    await go(page, `#/tools/proposals/agreements/${ids.agreement}/print`);
    const sheet = main(page).getByTestId('agreement-sheet');
    await expect(sheet).toContainText('For the client');
    await expect(sheet).toContainText('Template, not legal advice');
    await check(page, problems, 'cp-05-agreement-print');

    await go(page, `#/tools/proposals/agreements/${ids.agreement}`);
    m = main(page);
    const accept = m.getByTestId('agreement-accept');
    await accept.getByLabel('Name typed by the client').fill('Sample Owner');
    await accept.getByLabel('How it was given').selectOption('whatsapp');
    await expect(m.getByTestId('agreement-accept-save')).toBeDisabled();
    await accept.getByLabel('I agree to this agreement and the proposal it refers to').check();
    await m.getByTestId('agreement-accept-save').click();
    await toast(page, 'Agreement accepted. The text is now frozen.');
    await expect(m).toContainText('Accepted by Sample Owner');
    await expect(m.getByTestId('agreement-terms')).toHaveCount(0);
    await check(page, problems, 'cp-06-agreement-accepted');

    await go(page, `#/tools/proposals/agreements/${ids.agreement}/print`);
    await expect(main(page).getByTestId('agreement-acceptance')).toContainText('Typed name: Sample Owner');
    await check(page, problems, 'cp-07-agreement-print-accepted');

    await go(page, `#/tools/proposals/${ids.proposal}`);
    await expect(main(page).locator('.badge', { hasText: /^Accepted$/ }).first()).toBeVisible();
    await go(page, `#/clients/${ids.client}`);
    const card = main(page).getByTestId('client-proposals');
    await expect(card).toContainText(/AA-P-\d+/);
    await expect(card).toContainText(/AA-SA-\d+/);
    await go(page, '#/tools/proposals');
    await expect(main(page).getByTestId('proposals-table')).toContainText(CLIENT);
    await check(page, problems, 'cp-08-proposals');
  });

  await test.step('a rights request: log, verify, export, close', async () => {
    await go(page, '#/tools/compliance');
    let m = main(page);
    await m.getByTestId('cc-tab-requests').click();
    await m.getByTestId('dsr-new').click();
    const form = m.getByTestId('dsr-form');
    await form.getByLabel('What they asked for').selectOption('access');
    await form.getByLabel('How it arrived').selectOption('email');
    await form.getByLabel('Email it came from').fill(EMAIL);
    await form.getByLabel('What they said').fill('Asked for a copy of what we hold.');
    await check(page, problems, 'cp-10-request-new');
    await m.getByTestId('dsr-save').click();
    await toast(page, /Request #\d+ logged/);
    m = main(page);
    await expect(m.getByTestId('dsr-detail')).toBeVisible();
    ids.request = idFromUrl(page);
    await expect(m).toContainText(CLIENT);
    await expect(m).toContainText(/days? left|Due today/);
    await m.getByTestId('dsr-verify').getByLabel('How you checked who is asking').selectOption('reply_from_contact');
    await m.getByRole('button', { name: 'Record check' }).click();
    await toast(page, 'Identity check recorded.');
    const [download] = await Promise.all([page.waitForEvent('download'), m.getByTestId('dsr-export').click()]);
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    await check(page, problems, 'cp-11-request');
    const close = m.getByTestId('dsr-close');
    await close.getByLabel('Outcome').selectOption('done');
    await close.getByLabel('Resolution').fill('Export sent by email.');
    await m.getByTestId('dsr-close-save').click();
    await toast(page, `Request #${ids.request} closed.`);
    await expect(m.getByTestId('dsr-actions')).toContainText(/closed|Closed/);
    await check(page, problems, 'cp-12-request-closed');
  });

  await test.step('an incident with live notice clocks', async () => {
    await go(page, '#/tools/compliance');
    let m = main(page);
    await m.getByTestId('cc-tab-breaches').click();
    await m.getByTestId('breach-new').click();
    const form = m.getByTestId('breach-form');
    await form.getByLabel('What happened (short title)').fill('Client site form exposed test entries');
    await form.getByLabel("A&A's role").selectOption('processor');
    await form.getByLabel('Client affected').selectOption(String(ids.client));
    await form.getByLabel('Description').fill('A misconfigured form page listed submissions for about an hour.');
    await check(page, problems, 'cp-13-breach-new');
    await m.getByTestId('breach-save').click();
    await toast(page, /Incident #\d+ recorded/);
    m = main(page);
    await expect(m.getByTestId('breach-detail')).toBeVisible();
    ids.breach = idFromUrl(page);
    const cert = m.getByTestId('clock-cert_in');
    await expect(cert).toContainText(/\d h \d\d min \d\d s left/);
    const before = await cert.textContent();
    await expect.poll(async () => cert.textContent(), { timeout: 5_000 }).not.toBe(before);
    await expect(m.getByTestId('clock-client')).toContainText(/left/);
    await expect(m.getByTestId('clock-board_detailed')).toContainText('Not needed');
    await m.getByTestId('notice-client').click();
    await expect(m.getByTestId('notice-client')).toBeChecked();
    await expect(m.getByTestId('clock-client')).toContainText('Sent');
    await check(page, problems, 'cp-14-breach');

    await go(page, '#/tools/compliance');
    m = main(page);
    await m.getByTestId('cc-tab-overview').click();
    await expect(m.getByTestId('compliance-overview').getByTestId('clock-cert_in')).toBeVisible();
    await check(page, problems, 'cp-15-overview');
  });

  await test.step('retention dry run, documents, then close the incident', async () => {
    let m = main(page);
    await m.getByTestId('cc-tab-retention').click();
    await m.getByTestId('retention-dry-run').click();
    await expect(m.getByTestId('compliance-retention')).toContainText('Dry run:');
    await expect(m.getByTestId('compliance-retention')).toContainText('Nothing has been removed yet.');
    await check(page, problems, 'cp-16-retention');

    await m.getByTestId('cc-tab-consent').click();
    await expect(m.getByTestId('compliance-consent')).toBeVisible();
    await check(page, problems, 'cp-17-consent');

    await m.getByTestId('cc-tab-documents').click();
    const docs = m.getByTestId('compliance-documents');
    await docs.getByLabel('Document', { exact: true }).selectOption('dpa');
    await docs.getByLabel(/^Client/).selectOption(String(ids.client));
    await check(page, problems, 'cp-18-documents');
    await docs.getByRole('link', { name: /Open printable/ }).click();
    m = main(page);
    await expect(m.getByTestId('compliance-doc')).toContainText(CLIENT);
    await expect(m.getByTestId('compliance-doc')).toContainText('Template, not legal advice');
    await check(page, problems, 'cp-19-dpa-print');

    await go(page, `#/tools/compliance/breaches/${ids.breach}`);
    m = main(page);
    await m.getByTestId('breach-close').getByLabel('What we learned and changed').fill('Form pages now require sign-in; checked all client sites.');
    await m.getByTestId('breach-close-save').click();
    await toast(page, 'Incident closed.');
  });

  const pages = (): Array<[string, string, string]> => [
    ['cp-30-compliance', '#/tools/compliance', 'Compliance'],
    ['cp-31-request', `#/tools/compliance/requests/${ids.request}`, 'Matching records'],
    ['cp-32-breach', `#/tools/compliance/breaches/${ids.breach}`, 'CERT-In'],
    ['cp-33-dpa', `#/tools/compliance/documents/dpa/print?client=${ids.client}`, CLIENT],
    ['cp-34-isms', '#/tools/compliance/documents/isms-review/print', 'review'],
    ['cp-35-proposals', '#/tools/proposals', 'Proposals'],
    ['cp-36-proposal', `#/tools/proposals/${ids.proposal}`, 'AA-P-'],
    ['cp-37-proposal-print', `#/tools/proposals/${ids.proposal}/print`, 'Next steps'],
    ['cp-38-agreement', `#/tools/proposals/agreements/${ids.agreement}`, 'AA-SA-'],
    ['cp-39-agreement-print', `#/tools/proposals/agreements/${ids.agreement}/print`, 'Governing law'],
    ['cp-40-client', `#/clients/${ids.client}`, 'Proposals'],
    ['cp-41-proposal-new', `#/tools/proposals/new?client=${ids.client}`, 'New proposal']
  ];

  await test.step('key pages at 768 px', async () => {
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const [name, hash, text] of pages().filter(([n]) => /3[0236789]-/.test(n))) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      await noSideScroll(page, `${name} at 768`);
      await check(page, problems, name);
    }
  });

  await test.step('every page at 375 px, with each compliance section', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [name, hash, text] of pages()) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      await noSideScroll(page, `${name} at 375`);
      await check(page, problems, name);
    }
    await go(page, '#/tools/compliance');
    for (const id of ['overview', 'consent', 'requests', 'retention', 'breaches', 'documents']) {
      await main(page).getByTestId(`cc-tab-${id}`).click();
      await expect(main(page).getByTestId(`compliance-${id}`)).toBeVisible();
      await noSideScroll(page, `compliance ${id} at 375`);
      await check(page, problems, `cp-5${['overview', 'consent', 'requests', 'retention', 'breaches', 'documents'].indexOf(id)}-compliance-${id}`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  });
});
