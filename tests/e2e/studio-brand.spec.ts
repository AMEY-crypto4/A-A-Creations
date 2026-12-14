// Logo & brand kit, QR codes and message templates, end to end on a fresh Studio with made-up data
// (example.com, +91 90000 xxxxx, example@upi). Covers: logo options for a client, edit, save the kit, the kit zip
// (all versions, guide, colours, README), a UPI QR with the kit logo, a WhatsApp QR, the contrast refusal, and a
// template filled for a lead with the consent gate, with axe and screenshots at 1280 and 375 px.
// Screenshots: test-results/studio/br-*.png
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { check, firstRunSetup, go, main, toast, watch } from './studio-helpers.ts';

const CLIENT = 'Example Ratnam Jewellers';
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

async function api(page: Page, path: string, body: unknown): Promise<any> {
  return page.evaluate(
    async ([p, b]) => {
      const r = await fetch(p as string, { method: 'POST', headers: { 'X-Studio': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`);
      return r.json();
    },
    [path, body] as const
  );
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

async function downloadBytes(page: Page, click: () => Promise<void>): Promise<{ name: string; bytes: Uint8Array }> {
  const [dl] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: dl.suggestedFilename(), bytes: new Uint8Array(readFileSync(await dl.path())) };
}

test.describe.configure({ mode: 'serial' });

test('Logo, brand kit, QR codes and templates at 1280 and 375 px', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await firstRunSetup(page);
  let kitPath = '';
  const ids = { client: 0, optedIn: 0, noOptIn: 0 };

  await test.step('made-up client and leads', async () => {
    ids.client = (await api(page, '/api/clients', { business_name: CLIENT, contact_name: 'Sample Owner', phone: '+91 90000 11111', email: 'owner@example.com', city: 'Mumbai', state: 'Maharashtra', industry: 'jewellers' })).client.id;
    ids.optedIn = (await api(page, '/api/leads', { business_name: 'Example Silver House', contact_name: 'Meera Sample', phone: '+91 90000 22222' })).lead.id;
    await api(page, `/api/leads/${ids.optedIn}/contacts`, { channel: 'visit', outcome: 'interested', whatsapp_opt_in: true });
    ids.noOptIn = (await api(page, '/api/leads', { business_name: 'Example No Optin Traders', contact_name: 'Ravi Sample', phone: '+91 90000 33333' })).lead.id;
  });

  await test.step('logo options for the client, edit and save the kit', async () => {
    await go(page, '#/tools/logo');
    const m = main(page);
    await expect(m.getByRole('heading', { level: 1 })).toHaveText('Logo & brand kit');
    await m.getByLabel(/^Client/).selectOption(String(ids.client));
    await expect(m.getByLabel(/^Business name/)).toHaveValue(CLIENT);
    await m.getByLabel(/^Tagline/).fill('Since 1998');
    await m.getByLabel(/^Industry/).selectOption('jewellers');
    await m.getByRole('button', { name: 'Make logo options' }).click();
    await expect(m.locator('.logo-concept')).toHaveCount(12);
    await check(page, problems, 'br-logo-options');
    await m.locator('.logo-concept').nth(1).click();
    await expect(m.getByRole('group', { name: 'Logo versions' })).toBeVisible();
    await m.getByRole('button', { name: /^One colour/ }).click();
    await m.getByRole('button', { name: /^Full colour/ }).click();
    await check(page, problems, 'br-logo-editor');
    await m.getByLabel('Layout', { exact: true }).selectOption('badge');
    await m.getByRole('button', { name: 'Save brand kit' }).click();
    await toast(page, 'Brand kit saved.');
    await expect(page).toHaveURL(/#\/tools\/logo\/\d+$/);
    kitPath = new URL(page.url()).hash;
    await expect(main(page).getByLabel('Layout', { exact: true })).toHaveValue('badge');
    await check(page, problems, 'br-logo-kit');
  });

  await test.step('brand kit zip has every version, the guide, colours and README', async () => {
    const { name, bytes } = await downloadBytes(page, () => main(page).getByRole('button', { name: /Brand kit \(\.zip\)/ }).click());
    expect(name).toBe('example-ratnam-jewellers-brand-kit.zip');
    const files = unzipSync(bytes);
    const names = Object.keys(files).map((n) => n.replace(/^example-ratnam-jewellers-brand-kit\//, ''));
    for (const want of ['logo/example-ratnam-jewellers-full-colour.svg', 'logo/example-ratnam-jewellers-one-colour.png', 'logo/example-ratnam-jewellers-reversed.png', 'social/example-ratnam-jewellers-avatar-640.png', 'favicon/favicon-32.png', 'favicon/favicon-180.png', 'favicon/favicon-512.png', 'colours.txt', 'brand-guide.html', 'README.txt']) {
      expect(names, want).toContain(want);
    }
    const get = (n: string) => files[`example-ratnam-jewellers-brand-kit/${n}`] ?? new Uint8Array();
    expect([...get('favicon/favicon-32.png').subarray(0, 4)]).toEqual(PNG_MAGIC);
    expect(strFromU8(get('brand-guide.html'))).toContain(CLIENT);
    expect(strFromU8(get('colours.txt'))).toMatch(/Primary\s+#[0-9a-f]{6}/);
    expect(strFromU8(get('logo/example-ratnam-jewellers-full-colour.svg'))).not.toMatch(/<text|<script/);
  });

  await test.step('UPI QR with the kit logo, saved; PNG and table tent download', async () => {
    await go(page, '#/tools/qr');
    const m = main(page);
    await m.getByTestId('qr-kind-upi').click();
    await m.getByLabel(/^UPI ID/).fill('example@upi');
    await m.getByLabel(/^Payee name/).fill(CLIENT);
    await m.getByLabel(/^Amount/).fill('499');
    await expect(m.locator('.qr-payload')).toHaveText('upi://pay?pa=example%40upi&pn=Example%20Ratnam%20Jewellers&am=499.00&cu=INR');
    await m.getByLabel('Centre logo').selectOption({ index: 1 });
    await expect(m.getByLabel('Error correction')).toHaveValue('H');
    await expect(m.getByTestId('qr-preview')).toBeVisible();
    await m.getByLabel('Client', { exact: true }).selectOption(String(ids.client));
    await m.getByLabel('Label', { exact: true }).fill('Counter');
    await check(page, problems, 'br-qr-upi');
    await m.getByRole('button', { name: 'Save', exact: true }).click();
    await toast(page, 'QR code saved.');
    await expect(m.getByRole('region', { name: 'Saved QR codes' })).toContainText('Counter');
    const png = await downloadBytes(page, () => m.getByRole('button', { name: /^PNG 2048px/ }).click());
    expect(png.name).toBe('qr-upi-counter-2048px.png');
    expect([...png.bytes.subarray(0, 4)]).toEqual(PNG_MAGIC);
    const tent = await downloadBytes(page, () => m.getByRole('button', { name: 'A4 table tent' }).click());
    expect(strFromU8(tent.bytes)).toContain('height="297mm"');
  });

  await test.step('WhatsApp QR, and unreadable colours are refused', async () => {
    const m = main(page);
    await m.getByTestId('qr-kind-whatsapp').click();
    await m.getByLabel(/^WhatsApp number/).fill('+91 90000 12345');
    await m.getByLabel(/^Message typed for them/).fill('Hi! I would like to see the catalogue.');
    await expect(m.locator('.qr-payload')).toContainText('https://wa.me/919000012345?text=Hi!%20I%20would');
    await check(page, problems, 'br-qr-whatsapp');
    await m.getByLabel('Code colour', { exact: true }).fill('#dddddd');
    await expect(m.getByText('This code would not scan')).toBeVisible();
    await expect(m.getByRole('button', { name: /^PNG/ })).toBeDisabled();
    await m.getByLabel('Code colour', { exact: true }).fill('#14161f');
    await expect(m.getByRole('button', { name: /^PNG/ })).toBeEnabled();
  });

  await test.step('template for a lead: consent gate, then filled and ready for WhatsApp', async () => {
    await go(page, '#/tools/templates');
    const m = main(page);
    await m.getByLabel('Search').fill('has a website');
    await m.getByRole('button', { name: /First message: has a website/ }).click();
    await m.getByLabel('Send to').selectOption(`lead:${ids.noOptIn}`);
    await expect(m.getByText('WhatsApp is off for this marketing message')).toBeVisible();
    await expect(m.getByRole('button', { name: 'Open in WhatsApp' })).toBeDisabled();
    await m.getByLabel('Send to').selectOption(`lead:${ids.optedIn}`);
    await m.getByLabel('Fill in: issue').fill('the menu is hard to read on phones');
    await expect(m.getByTestId('tpl-preview')).toContainText('Hi Meera Sample');
    await expect(m.getByTestId('tpl-preview')).toContainText('the menu is hard to read on phones');
    await expect(m.getByRole('link', { name: /Open in WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/919000022222\?text=Hi%20Meera%20Sample/);
    await check(page, problems, 'br-templates');
  });

  await test.step('the same pages at 375 px', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [name, hash, text] of [
      ['br-logo-kit', kitPath, 'Save changes'],
      ['br-qr', '#/tools/qr', 'QR codes'],
      ['br-templates', '#/tools/templates', 'Message templates']
    ] as const) {
      await go(page, hash);
      await expect(main(page)).toContainText(text);
      await noSideScroll(page, name);
      await check(page, problems, name);
    }
  });
});
