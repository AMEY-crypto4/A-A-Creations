// Find leads and Website audit, end to end, with no real network: OpenStreetMap (Nominatim + Overpass) is a stub on
// 127.0.0.1:4392 and the audited websites are a stub on port 4393 (127.0.0.1 and [::1]), allowed only through the
// test-only STUDIO_AUDIT_TEST_ALLOW setting in studio.config.ts. Made-up businesses, 90000-series phone numbers.
// Covers: search, add as leads, single audit, bulk audit, the report, the print view and the lead card, at 1280,
// 768 and 375 px. Screenshots: test-results/studio/finder-*.png
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { BAD_HTML, GOOD_HTML } from '../../apps/studio/test/audit-fixtures.ts';
import { check, firstRunSetup, go, main, toast, watch } from './studio-helpers.ts';

const seen = { nominatimUA: '', overpassUA: '', overpassQuery: '' };

const ELEMENTS = [
  { type: 'node', id: 9000001, lat: 19.0501, lon: 72.8301, tags: { name: 'Sample Gold House', shop: 'jewelry', phone: '+91 90000 00001', website: 'http://127.0.0.1:4393/', 'addr:street': 'Sample Road', 'addr:city': 'Mumbai' } },
  { type: 'way', id: 9000002, center: { lat: 19.0502, lon: 72.8302 }, tags: { name: 'Sample Sweets Corner', shop: 'jewelry', phone: '+91 90000 00002', website: 'http://[::1]:4393/old/' } },
  { type: 'node', id: 9000003, lat: 19.0503, lon: 72.8303, tags: { name: 'Sample Silver Works', shop: 'jewelry', phone: '+91 90000 00003' } }
];

function osmStub(): Server {
  return createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.startsWith('/nominatim')) {
        seen.nominatimUA = String(req.headers['user-agent']);
        res.end(JSON.stringify([{ lat: '19.0500', lon: '72.8300', display_name: 'Sample Market, Mumbai, Maharashtra, India' }]));
      } else if (req.url?.startsWith('/overpass') && req.method === 'POST') {
        seen.overpassUA = String(req.headers['user-agent']);
        seen.overpassQuery = new URLSearchParams(body).get('data') ?? '';
        res.end(JSON.stringify({ elements: ELEMENTS }));
      } else {
        res.statusCode = 404;
        res.end('{}');
      }
    });
  });
}

const PAGES: Record<string, [string, string]> = {
  '/robots.txt': ['text/plain', 'User-agent: *\nDisallow: /private/\n'],
  '/': ['text/html; charset=utf-8', GOOD_HTML],
  '/old/': ['text/html; charset=utf-8', BAD_HTML],
  '/sitemap.xml': ['application/xml', '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>/</loc></url></urlset>']
};

function siteStub(): Server {
  return createServer((req, res) => {
    const page = PAGES[(req.url ?? '/').split('?')[0] as string];
    if (!page) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    res.setHeader('Content-Type', page[0]);
    res.end(page[1]);
  });
}

const servers: Server[] = [];
const listen = (s: Server, port: number, host: string) => new Promise<void>((ok, fail) => s.once('error', fail).listen(port, host, () => ok()));

test.beforeAll(async () => {
  const osm = osmStub();
  const site = siteStub();
  servers.push(osm, site);
  await listen(osm, 4392, '127.0.0.1');
  await listen(site, 4393, '::'); // dual stack: 127.0.0.1:4393 and [::1]:4393
});
test.afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise((ok) => s.close(ok))));
});

async function openReport(page: Page, business: string) {
  await main(page).getByRole('row', { name: new RegExp(business) }).getByRole('link').first().click();
  await expect(main(page).getByTestId('audit-message')).toBeVisible({ timeout: 30_000 });
}

test('Find leads and Website audit, at 1280, 768 and 375 px', async ({ page }) => {
  const problems = watch(page);
  await firstRunSetup(page);
  const m = main(page);

  await test.step('single audit of one address', async () => {
    await go(page, '#/tools/audit');
    await check(page, problems, 'finder-10-audit-empty');
    await m.getByLabel('Website address').fill('http://127.0.0.1:4393/old/');
    await m.getByRole('button', { name: 'Run audit' }).click();
    await expect(m.getByTestId('audit-message')).toBeVisible({ timeout: 30_000 });
    await expect(m.locator('.audit-score-n')).toHaveText(/^\d+$/);
    await expect(m).toContainText('What this costs you:');
    await check(page, problems, 'finder-11-audit-single');
  });

  await test.step('search OpenStreetMap (stub) and add as leads', async () => {
    await go(page, '#/finder');
    await check(page, problems, 'finder-01-empty');
    await m.getByLabel('What', { exact: true }).selectOption({ label: 'Jewellers' });
    await m.getByLabel(/^Area/).fill('Sample Market, Mumbai');
    await m.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(m.getByRole('heading', { name: /Jewellers near Sample Market/ })).toBeVisible();
    await expect(m.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();
    expect(seen.nominatimUA).toBe('AAStudio/1.0 (local lead finder)');
    expect(seen.overpassUA).toBe('AAStudio/1.0 (local lead finder)');
    expect(seen.overpassQuery).toContain('["shop"="jewelry"]');
    await check(page, problems, 'finder-02-results');

    await m.getByLabel('Only businesses without a website').check();
    await expect(m.getByRole('cell', { name: 'Sample Gold House' })).toHaveCount(0);
    await expect(m.getByText('Sample Silver Works')).toBeVisible();
    await m.getByLabel('Only businesses without a website').uncheck();

    await m.getByLabel('Select all new businesses shown').check();
    await m.getByRole('button', { name: 'Add 3 leads' }).click();
    await toast(page, '3 leads added.');
    // "Hide existing leads and clients" is on by default, so the new leads drop out of the list.
    await expect(m.getByText('Every result is hidden by the filters above.')).toBeVisible();
    await m.getByLabel('Hide existing leads and clients').uncheck();
    await expect(m.getByLabel('Select Sample Gold House')).toBeDisabled();
    await expect(m.getByRole('button', { name: 'Add as leads' })).toBeDisabled();
    await check(page, problems, 'finder-03-added');
  });

  await test.step('bulk audit of the new leads', async () => {
    await m.getByRole('button', { name: 'Audit 2 websites' }).click();
    await expect(m.getByTestId('audit-batch-progress')).toHaveText(/2 of 2 checked/, { timeout: 45_000 });
    await check(page, problems, 'finder-12-audit-batch');
  });

  await test.step('report, mark sent, print view and the lead card', async () => {
    await openReport(page, 'Sample Gold House');
    await expect(m.getByRole('link', { name: 'Open WhatsApp' })).toBeVisible();
    await expect(m.getByTestId('audit-message')).toContainText('/100');
    await m.getByRole('button', { name: 'Mark audit sent' }).click();
    await toast(page, 'audit report sent');
    await check(page, problems, 'finder-13-report');
    await m.getByRole('button', { name: 'Log contact' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save contact' }).click();
    await toast(page, 'Contact with Sample Gold House logged.');

    await m.getByRole('link', { name: 'Print / PDF' }).click();
    await expect(m.locator('.doc-title')).toHaveText('Website audit');
    await check(page, problems, 'finder-14-print');

    await m.getByRole('link', { name: 'Back to the report' }).click();
    await m.getByRole('link', { name: 'Sample Gold House' }).click();
    await expect(m.getByRole('heading', { name: 'Website audit' })).toBeVisible();
    await expect(m.getByRole('link', { name: 'Open report' })).toBeVisible();
    await expect(m).toContainText(/Website audited: \d+\/100/);
    await expect(m.getByTestId('lead-contact-count')).toHaveText('1');
    await check(page, problems, 'finder-15-lead');
  });

  for (const [width, height] of [
    [768, 1024],
    [375, 812]
  ] as const) {
    await test.step(`screens at ${width} px`, async () => {
      await page.setViewportSize({ width, height });
      await go(page, '#/finder');
      await m.getByRole('button', { name: /^Jewellers near Sample Market/ }).first().click();
      await expect(m.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();
      await check(page, problems, 'finder-02-results');
      await go(page, '#/tools/audit');
      await check(page, problems, 'finder-12-audit-batch');
      await openReport(page, 'Sample Sweets Corner');
      await check(page, problems, 'finder-13-report');
      await m.getByRole('link', { name: 'Print / PDF' }).click();
      await check(page, problems, 'finder-14-print');
    });
  }
});
