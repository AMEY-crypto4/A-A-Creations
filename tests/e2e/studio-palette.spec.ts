// Command palette (Ctrl K / Cmd K), end to end on a fresh Studio with made-up data (example names only).
// Covers: Ctrl+K from a page and from inside a form field, the button in the title bar, every section and the
// common actions listed, typing to filter, arrow keys moving aria-activedescendant, Enter navigating, a lead and a
// client found by name, the "No matches" state, Tab kept inside the dialog, Esc closing with focus returned,
// Cmd+K, and axe with the palette open at 1280 and 360 px. Screenshots: test-results/studio/pal-*.png
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { check, firstRunSetup, main, watch } from './studio-helpers.ts';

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

const SECTIONS = [
  'Home',
  'Leads',
  'Find leads',
  'Clients',
  'Pipeline',
  'Projects',
  'Quotes',
  'Invoices',
  'Business profile',
  'Price list & margins',
  'Logo & brand kit',
  'QR codes',
  'Message templates',
  'Website audit',
  'Site generator',
  'Compliance',
  'Proposals & agreements',
  'Settings'
];
const ACTIONS = ['New lead', 'Find leads nearby', 'Import leads', 'New client', 'New quote', 'New invoice', 'New project', 'New proposal', 'New website'];

test.describe.configure({ mode: 'serial' });

test('Command palette: keyboard, search, navigation, focus and axe at 1280 and 360 px', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await firstRunSetup(page);
  const leadId = (await api(page, '/api/leads', { business_name: 'Example Kesar Jewellers', contact_name: 'Sample Owner', phone: '+91 90000 55555', city: 'Pune' })).lead.id as number;
  const clientId = (await api(page, '/api/clients', { business_name: 'Example Sunrise Dental', contact_name: 'Sample Doctor', city: 'Mumbai' })).client.id as number;

  const dialog = page.getByRole('dialog', { name: 'Search or jump to' });
  const input = dialog.getByRole('combobox', { name: 'Search or jump to' });
  const listbox = dialog.getByRole('listbox');
  const trigger = page.getByRole('button', { name: 'Search or jump to…' });
  const option = (name: string) => listbox.getByRole('option', { name, exact: true });
  const activeOption = async () => {
    const id = await input.getAttribute('aria-activedescendant');
    expect(id, 'aria-activedescendant').toBeTruthy();
    return page.locator(`[id="${id}"]`);
  };

  await test.step('Ctrl+K opens it from the page; every section and the common actions are listed', async () => {
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-keyshortcuts', /Control\+K/);
    const newLead = main(page).getByRole('link', { name: 'New lead' });
    await newLead.focus();
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(input).toHaveAttribute('aria-controls', (await listbox.getAttribute('id')) ?? 'missing');
    for (const name of [...SECTIONS, ...ACTIONS]) await expect(option(name), name).toHaveCount(1);
    await expect(option('Leads')).toHaveAccessibleDescription('Work');
    const first = await activeOption();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(listbox.locator('[aria-selected="true"]')).toHaveCount(1);
    await check(page, problems, 'pal-01-open');
  });

  await test.step('typing filters, arrow keys move the highlight, Enter navigates', async () => {
    await input.fill('new');
    await expect(option('Home')).toHaveCount(0);
    await expect(await activeOption()).toHaveAccessibleName('New lead');
    await page.keyboard.press('ArrowDown');
    await expect(await activeOption()).toHaveAccessibleName('New client');
    await expect(option('New client')).toHaveAttribute('aria-selected', 'true');
    await expect(option('New lead')).toHaveAttribute('aria-selected', 'false');
    await page.keyboard.press('ArrowUp');
    await expect(await activeOption()).toHaveAccessibleName('New lead');
    await page.keyboard.press('ArrowUp');
    await expect(await activeOption()).toHaveAccessibleName('New website');
    await check(page, problems, 'pal-02-filtered');

    await input.fill('pipe');
    await expect(await activeOption()).toHaveAccessibleName('Pipeline');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#\/pipeline$/);
    await expect(main(page).getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
    await expect(page.locator('#main')).toBeFocused();
  });

  await test.step('leads and clients are found by name', async () => {
    await trigger.click();
    await expect(input).toBeFocused();
    await input.fill('kesar');
    await expect(option('Example Kesar Jewellers')).toBeVisible();
    await expect(option('Example Kesar Jewellers')).toHaveAccessibleDescription(/^Lead · New · Sample Owner · Pune$/);
    await expect(await activeOption()).toHaveAccessibleName('Example Kesar Jewellers');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#/leads/${leadId}$`));
    await expect(main(page).getByRole('heading', { level: 1, name: 'Example Kesar Jewellers' })).toBeVisible();

    await page.keyboard.press('Control+k');
    await input.fill('sunrise');
    await expect(option('Example Sunrise Dental')).toBeVisible();
    await expect(option('Example Sunrise Dental')).toHaveAccessibleDescription(/^Client · /);
    await expect(await activeOption()).toHaveAccessibleName('Example Sunrise Dental');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#/clients/${clientId}$`));
    await expect(main(page).getByRole('heading', { level: 1, name: 'Example Sunrise Dental' })).toBeVisible();
  });

  await test.step('from inside a form field: No matches, Tab stays inside, Esc closes and focus returns', async () => {
    const field = main(page).getByLabel('Business name');
    await field.focus();
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await input.fill('zzqqxx');
    await expect(dialog.getByText('No matches')).toBeVisible();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await expect(input).not.toHaveAttribute('aria-activedescendant', /.+/);
    await expect(listbox).toBeHidden();
    await check(page, problems, 'pal-03-no-matches');

    const close = dialog.getByRole('button', { name: 'Esc (close)' });
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(input).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(field).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`#/clients/${clientId}$`));
  });

  await test.step('Ctrl+K again closes it; Cmd+K opens it too; the button gets focus back', async () => {
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Meta+k');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  await test.step('360 px: opens from the button, fits the screen, no sideways scroll', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await input.fill('in');
    await expect(option('Invoices')).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box, 'dialog box').not.toBeNull();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 999) <= 360, 'dialog fits in 360 px').toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'scrolls sideways at 360 px').toBeLessThanOrEqual(1);
    await check(page, problems, 'pal-04-open');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
