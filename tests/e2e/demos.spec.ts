// End-to-end checks for the three generated demo sites under /demos/<name>/.
// The server (packages/sitegen/scripts/serve.ts) sends the strict CSP, so any inline script,
// inline style or handler would surface here as a CSP violation.
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { basketMessage, type BasketLine } from '../../packages/core/src/whatsapp.ts';

type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page'];

const SHOTS = 'test-results/demos';
const WA = '918454021541';
const DEMOS = ['jeweller', 'clinic', 'shop'] as const;
const PAGES = ['index.html', 'catalogue.html', 'privacy.html', '404.html'] as const;
const WIDTHS = [360, 1280] as const;

declare global {
  interface Window { __cspViolations: string[] }
}

/** Collects console errors, page errors and CSP violations for a page. */
async function watch(page: Page): Promise<() => Promise<string[]>> {
  const errors: string[] = [];
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`);
    });
  });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return async () => {
    const csp = await page.evaluate(() => window.__cspViolations ?? []).catch(() => [] as string[]);
    return [...errors, ...csp.map((c) => `csp: ${c}`)];
  };
}

/** Loads every lazy image so full-page screenshots are complete, then waits for them. */
async function loadImages(page: Page): Promise<void> {
  await page.evaluate(() => { document.querySelectorAll('img[loading="lazy"]').forEach((i) => { (i as HTMLImageElement).loading = 'eager'; }); });
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0), undefined, { timeout: 10_000 });
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function seriousAxe(page: Page, exclude: string[] = []): Promise<string[]> {
  // @axe-core/playwright types come from a second playwright-core copy in node_modules; the runtime objects are the same.
  let builder = new AxeBuilder({ page: page as unknown as AxePage }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  for (const sel of exclude) builder = builder.exclude(sel);
  const result = await builder.analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

const visibleCards = (page: Page) => page.locator('li[data-code]:visible');

for (const demo of DEMOS) {
  for (const width of WIDTHS) {
    test(`${demo} at ${width}px: clean console, no overflow, accessible`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height: width < 500 ? 780 : 900 } });
      const page = await context.newPage();
      const problems = await watch(page);
      for (const file of PAGES) {
        const res = await page.goto(`/demos/${demo}/${file}`, { waitUntil: 'networkidle' });
        expect(res?.status(), file).toBe(200);
        await expect(page.locator('.demo-banner'), file).toContainText('Demo website for a fictional business');
        await expect(page.locator('meta[name="robots"]'), file).toHaveAttribute('content', /noindex/);
        await expect(page.locator('h1'), file).toHaveCount(1);
        await loadImages(page);
        expect(await horizontalOverflow(page), `${file} horizontal overflow`).toBeLessThanOrEqual(0);
        expect(await seriousAxe(page), `${file} axe`).toEqual([]);
        await page.screenshot({ path: `${SHOTS}/${demo}-${file.replace('.html', '')}-${width}.png`, fullPage: true });
      }
      expect(await problems()).toEqual([]);
      await context.close();
    });
  }
}

test('jeweller basket: add 3, change quantity, send builds the WhatsApp message', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const page = await context.newPage();
  const problems = await watch(page);
  await page.goto('/demos/jeweller/catalogue.html', { waitUntil: 'networkidle' });

  const picks = ['RG-101', 'NK-201', 'ER-301'];
  for (const code of picks) await page.locator(`li[data-code="${code}"] [data-add]`).click();
  await expect(page.locator('.mbar [data-basket-count]')).toHaveText('3');
  await expect(page.locator('li[data-code="NK-201"] [data-in-list]')).toHaveText('In your list');

  await page.locator('[data-open-basket]:visible').first().click();
  const sheet = page.locator('#basket');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('li.line')).toHaveCount(3);

  const necklace = sheet.locator('li.line', { hasText: 'NK-201' });
  await necklace.getByRole('button', { name: 'Increase quantity' }).click();
  await necklace.getByRole('button', { name: 'Increase quantity' }).click();
  await necklace.getByRole('button', { name: 'Decrease quantity' }).click();
  await expect(necklace.locator('output')).toHaveText('2');

  const names = await Promise.all(picks.map((c) => page.locator(`li[data-code="${c}"]`).getAttribute('data-name')));
  const lines: BasketLine[] = picks.map((code, i) => ({ code, name: names[i] ?? '', qty: code === 'NK-201' ? 2 : 1 }));
  const expected = '[Demo] I saw your jeweller demo and want a site like this.\n\n' + basketMessage('Saanjh Fine Jewellery', lines, 'design');

  const send = sheet.locator('a[data-send]');
  await expect(send).toBeVisible();
  const href = (await send.getAttribute('href')) ?? '';
  expect(href.startsWith(`https://wa.me/${WA}?text=`)).toBe(true);
  const text = decodeURIComponent(href.slice(href.indexOf('?text=') + 6));
  expect(text).toBe(expected);
  for (const code of picks) expect(text).toContain(`(${code})`);
  expect(text).toContain('(NK-201) × 2');

  expect(await seriousAxe(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/jeweller-basket-360.png` });

  // The list survives a reload (localStorage) and Remove updates the message.
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.mbar [data-basket-count]')).toHaveText('3');
  await page.locator('[data-open-basket]:visible').first().click();
  await sheet.getByRole('button', { name: /^Remove .*/ }).first().click();
  await expect(sheet.locator('li.line')).toHaveCount(2);
  const after = decodeURIComponent(((await sheet.locator('a[data-send]').getAttribute('href')) ?? '').split('?text=')[1] ?? '');
  expect(after).not.toContain('(RG-101)');
  expect(after).toContain('(NK-201) × 2');

  // Clearing hides the send link.
  await sheet.locator('[data-basket-clear]').click();
  await expect(sheet.locator('a[data-send]')).toBeHidden();
  expect(await problems()).toEqual([]);
  await context.close();
});

test('jeweller item details dialog opens with the design and an enquiry link', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const problems = await watch(page);
  await page.goto('/demos/jeweller/catalogue.html', { waitUntil: 'networkidle' });
  await page.locator('li[data-code="RG-103"] .card-open').click();
  const dialog = page.locator('#item-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('RG-103');
  const wa = (await dialog.locator('[data-detail-wa]').getAttribute('href')) ?? '';
  expect(wa.startsWith(`https://wa.me/${WA}?text=`)).toBe(true);
  expect(decodeURIComponent(wa)).toContain('RG-103');
  await loadImages(page);
  expect(await seriousAxe(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/jeweller-detail-1280.png` });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await problems()).toEqual([]);
  await context.close();
});

test('jeweller filters and search narrow the results', async ({ page }) => {
  const problems = await watch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/demos/jeweller/catalogue.html', { waitUntil: 'networkidle' });
  await expect(visibleCards(page)).toHaveCount(24);

  await page.locator('#f-search').fill('ruby');
  await expect(page.locator('[data-count]')).toContainText('Showing');
  const ruby = await visibleCards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-search') ?? ''));
  expect(ruby.length).toBeGreaterThan(0);
  expect(ruby.length).toBeLessThan(24);
  for (const s of ruby) expect(s.toLowerCase()).toContain('ruby');

  await page.locator('#f-search').fill('zzzz no such design');
  await expect(page.locator('[data-empty]')).toBeVisible();
  await expect(visibleCards(page)).toHaveCount(0);
  await page.locator('[data-empty] [data-clear]').click();
  await expect(visibleCards(page)).toHaveCount(24);

  await page.locator('[data-chips] button', { hasText: /^Rings/ }).click();
  await expect(visibleCards(page)).toHaveCount(4);
  for (const cat of await visibleCards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-cat')))) expect(cat).toBe('rings');
  await expect(page.locator('[data-chips] button', { hasText: /^Rings/ })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-chips] button', { hasText: /^All$/ }).click();
  await expect(visibleCards(page)).toHaveCount(24);

  const metal = page.locator('select[data-attr="metal"]');
  await metal.selectOption('Rose gold');
  const rose = await visibleCards(page).evaluateAll((els) => els.map((e) => JSON.parse(e.getAttribute('data-attrs') ?? '{}') as Record<string, string>));
  expect(rose.length).toBeGreaterThan(0);
  expect(rose.length).toBeLessThan(24);
  for (const a of rose) expect(a.metal).toBe('Rose gold');
  await page.locator('[data-status] [data-clear]').click();
  await expect(visibleCards(page)).toHaveCount(24);
  expect(await problems()).toEqual([]);
});

test('mobile filters toggle reveals the filter panel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/demos/jeweller/catalogue.html', { waitUntil: 'networkidle' });
  const toggle = page.locator('[data-filters-toggle]');
  await expect(page.locator('#filters-panel')).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#filters-panel')).toBeVisible();
  await page.locator('select[data-attr="metal"]').selectOption('White gold');
  await expect(page.locator('[data-filter-count]')).toHaveText('1');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/jeweller-filters-360.png` });
});

test('shop: sort by price and basket total', async ({ page }) => {
  const problems = await watch(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/demos/shop/catalogue.html', { waitUntil: 'networkidle' });
  await expect(visibleCards(page)).toHaveCount(30);
  await page.locator('select[data-sort]').selectOption('price-asc');
  const prices = await page.locator('section[data-group]').first().locator('li[data-code]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-price'))));
  expect(prices.length).toBeGreaterThan(1);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));

  await page.locator('#f-search').fill('dal');
  await expect(page.locator('[data-count]')).toContainText('Showing 3 of 30');
  await page.locator('#f-search').fill('');

  await page.locator('li[data-code="ST-01"] [data-add]').click();
  await page.locator('li[data-code="ST-01"] [data-add]').click();
  await page.locator('li[data-code="PJ-01"] [data-add]').click();
  await page.locator('[data-open-basket]:visible').first().click();
  const p1 = Number(await page.locator('li[data-code="ST-01"]').getAttribute('data-price'));
  const p2 = Number(await page.locator('li[data-code="PJ-01"]').getAttribute('data-price'));
  const total = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(p1 * 2 + p2);
  await expect(page.locator('#basket [data-total]')).toBeVisible();
  await expect(page.locator('#basket [data-total-value]')).toHaveText(`₹${total}`);
  const text = decodeURIComponent(((await page.locator('#basket a[data-send]').getAttribute('href')) ?? '').split('?text=')[1] ?? '');
  expect(text).toContain('(ST-01) × 2');
  expect(text).toContain('(PJ-01)');
  await page.screenshot({ path: `${SHOTS}/shop-basket-1280.png` });
  expect(await problems()).toEqual([]);
});

test('clinic: no basket, appointment requests and the health-data notice', async ({ page }) => {
  const problems = await watch(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/demos/clinic/catalogue.html', { waitUntil: 'networkidle' });
  await expect(page.locator('#basket')).toHaveCount(0);
  await expect(page.locator('[data-add]')).toHaveCount(0);
  await expect(page.locator('.notice').first()).toContainText('do not send symptoms');
  const href = (await page.locator('a[data-wa-item]').first().getAttribute('href')) ?? '';
  expect(href.startsWith(`https://wa.me/${WA}?text=`)).toBe(true);
  const text = decodeURIComponent(href.split('?text=')[1] ?? '');
  expect(text.startsWith('[Demo] I saw your clinic demo')).toBe(true);
  expect(text).toContain('Preferred day and time');
  expect(await problems()).toEqual([]);
});

test('basket still works when localStorage throws', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  const page = await context.newPage();
  const problems = await watch(page);
  await page.goto('/demos/jeweller/catalogue.html', { waitUntil: 'networkidle' });
  await page.locator('li[data-code="BG-401"] [data-add]').click();
  await expect(page.locator('.mbar [data-basket-count]')).toHaveText('1');
  await page.locator('[data-open-basket]:visible').first().click();
  await expect(page.locator('#basket a[data-send]')).toHaveAttribute('href', /BG-401/);
  expect(await problems()).toEqual([]);
  await context.close();
});

async function noJsContext(browser: import('@playwright/test').Browser, width: number): Promise<BrowserContext> {
  return browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 780 } });
}

test('with JavaScript disabled the catalogue stays complete and readable', async ({ browser }) => {
  for (const demo of DEMOS) {
    const context = await noJsContext(browser, 360);
    const page = await context.newPage();
    await page.goto(`/demos/${demo}/catalogue.html`);
    const total = await page.locator('li[data-code]').count();
    expect(total, demo).toBeGreaterThanOrEqual(10);
    await expect(visibleCards(page), demo).toHaveCount(total);
    // Every card shows its name and code, and offers a working WhatsApp link.
    const titles = page.locator('li[data-code] .card-title');
    await expect(titles, demo).toHaveCount(total);
    for (const t of await titles.allInnerTexts()) expect(t.trim().length).toBeGreaterThan(2);
    const links = await page.locator('li[data-code] a[data-wa-item]').evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
    expect(links.length, demo).toBe(total);
    for (const l of links) expect(l.startsWith(`https://wa.me/${WA}?text=`)).toBe(true);
    // JS-only controls stay out of the way.
    await expect(page.locator('[data-tools]'), demo).toBeHidden();
    await expect(page.locator('[data-add]:visible'), demo).toHaveCount(0);
    await expect(page.locator('[data-open-basket]:visible'), demo).toHaveCount(0);
    // Category chips are plain anchor links.
    const chip = page.locator('[data-chips] a').first();
    await expect(chip, demo).toHaveAttribute('href', /^#c-/);
    expect(await horizontalOverflow(page), demo).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${demo}-catalogue-nojs-360.png`, fullPage: true });
    await context.close();
  }
});
