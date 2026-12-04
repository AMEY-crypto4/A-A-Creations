// End-to-end checks for the public site (apps/site), run against `astro preview` of the built dist.
// Every page is loaded under the production Content-Security-Policy from netlify.toml (injected
// here, since the preview server sends no headers), so inline code or third-party requests show up
// as console errors.
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DIST = join(ROOT, 'apps', 'site', 'dist');
const SHOTS = join(ROOT, 'test-results', 'site');
mkdirSync(SHOTS, { recursive: true });

interface PricingJson {
  packages: Array<{ id: string; price: number }>;
  addons: Array<{ id: string; price: number; unit: string }>;
  usd: { inrPerUsd: number };
}
interface BusinessJson {
  site: { url: string };
  contact: { whatsapp: string; email: string };
  notices: { privacyNoticeVersion: string };
}
interface IndustriesJson {
  industries: Array<{ id: string }>;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T;
}
const pricing = readJson<PricingJson>('content/pricing.json');
const business = readJson<BusinessJson>('content/business.json');
const industries = readJson<IndustriesJson>('content/industries.json').industries;

const inr = (n: number) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;
const usd = (n: number) => `≈ $${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n / pricing.usd.inrPerUsd))}`;
const priceOf = (id: string) => {
  const item = pricing.packages.find((p) => p.id === id) ?? pricing.addons.find((a) => a.id === id);
  if (!item) throw new Error(`No price for ${id}`);
  return item.price;
};

/** Published insight posts (not drafts, not _TEMPLATE.md) and their tags, read from the Markdown sources. */
const INSIGHTS = (() => {
  const dir = join(ROOT, 'apps', 'site', 'src', 'content', 'insights');
  const posts: Array<{ id: string; tags: string[] }> = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md') || name.startsWith('_')) continue;
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, name), 'utf8'))?.[1] ?? '';
    if (/^draft:\s*true\s*$/m.test(front)) continue;
    const inline = /^tags:\s*\[([^\]]*)\]/m.exec(front)?.[1];
    const listed = /^tags:\s*\r?\n((?:\s+-\s*.+\r?\n?)+)/m.exec(front)?.[1];
    const tags = (inline ? inline.split(',') : (listed ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*-\s*/, '')))
      .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
    posts.push({ id: name.replace(/\.md$/, ''), tags });
  }
  return posts;
})();
const INSIGHT_TAGS = [...new Set(INSIGHTS.flatMap((p) => p.tags))].sort();

const PAGES = [
  '/',
  '/services/',
  '/pricing/',
  '/industries/',
  ...industries.map((i) => `/industries/${i.id}/`),
  '/work/',
  '/insights/',
  ...INSIGHTS.map((p) => `/insights/${p.id}/`),
  ...INSIGHT_TAGS.map((t) => `/insights/tag/${t}/`),
  '/faq/',
  '/audit/',
  '/contact/',
  '/about/',
  '/terms/',
  '/privacy/',
  '/privacy/request/',
  '/privacy/request/received/',
  '/cookies/',
  '/grievance/',
  '/security/',
  '/thanks/',
  '/enquiry-error/'
];
const WIDTHS = [360, 768, 1280];

/** A Content-Security-Policy from netlify.toml for a given `for` pattern, minus upgrade-insecure-requests
 * (the preview server is plain http). */
function cspFor(pattern: string): string {
  const toml = readFileSync(join(ROOT, 'netlify.toml'), 'utf8');
  for (const block of toml.split('[[headers]]').slice(1)) {
    if (!block.includes(`for = "${pattern}"`)) continue;
    const m = /Content-Security-Policy\s*=\s*"([^"]+)"/.exec(block);
    if (!m?.[1]) continue;
    return m[1]
      .split(';')
      .map((d) => d.trim())
      .filter((d) => d && d !== 'upgrade-insecure-requests')
      .join('; ');
  }
  throw new Error(`No Content-Security-Policy for ${pattern} in netlify.toml`);
}
const CSP = cspFor('/*');
/** Netlify sends both matching CSPs for /demos/* joined by a comma: two policies, both enforced. */
const DEMO_CSP = `${CSP}, ${cspFor('/demos/*')}`;

async function withCsp(page: Page, policy: string = CSP): Promise<void> {
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } });
  });
}

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      const text = msg.text();
      if (msg.type() === 'warning' && !/Content Security Policy|Refused/i.test(text)) return;
      errors.push(`${msg.type()}: ${text}`);
    }
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

const slug = (path: string) => (path === '/' ? 'home' : path.replace(/^\/|\/$/g, '').replace(/\//g, '_'));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Every page at 360 / 768 / 1280                                      */
/* ------------------------------------------------------------------ */

test.describe('every page', () => {
  test.use({ reducedMotion: 'reduce' });
  for (const width of WIDTHS) {
    for (const path of PAGES) {
      test(`${path} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await withCsp(page);
        const errors = watchConsole(page);
        const res = await page.goto(path, { waitUntil: 'networkidle' });
        expect(res?.status(), 'HTTP status').toBe(200);
        await page.evaluate(async () => {
          await document.fonts.ready;
        });

        const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
        expect(size.scroll, 'no horizontal scroll').toBeLessThanOrEqual(size.inner);

        // Cast: @axe-core/playwright is typed against a different playwright-core copy in node_modules.
        const axe = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        const serious = axe.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
        expect(serious, 'axe serious/critical violations').toEqual([]);

        // Buttons and button-styled links are at least 44 x 44 px.
        const small = await page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLElement>('.btn, button, [role="slider"]'))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden';
            })
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.height < 43.5 || r.width < 43.5;
            })
            .map((el) => `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}"`)
        );
        expect(small, 'tap targets under 44px').toEqual([]);

        await page.screenshot({ path: join(SHOTS, `${slug(path)}-${width}.png`), fullPage: true });
        expect(errors, 'console errors').toEqual([]);
      });
    }
  }
});

/* ------------------------------------------------------------------ */
/* Behaviour                                                           */
/* ------------------------------------------------------------------ */

test('unknown URLs get the 404 page with status 404', async ({ page }) => {
  await withCsp(page);
  const res = await page.goto('/this-page-does-not-exist/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toContainText('never existed');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: join(SHOTS, '404-360.png'), fullPage: true });
});

test('INR/USD toggle converts prices, sets aria-pressed and is remembered', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  await page.goto('/pricing/');
  const toggle = page.locator('div[data-currency]');
  await expect(toggle).toBeVisible();
  const inrBtn = toggle.locator('[data-currency-option="INR"]');
  const usdBtn = toggle.locator('[data-currency-option="USD"]');
  await expect(inrBtn).toHaveAttribute('aria-pressed', 'true');
  const growth = priceOf('growth');
  const first = page.locator(`#packages [data-inr="${growth}"]`).first();
  await expect(first).toHaveText(inr(growth));

  await usdBtn.click();
  await expect(usdBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(inrBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(first).toHaveText(usd(growth));
  await expect(page.locator('[data-usd-note]')).toBeVisible();
  await expect(page.locator('[data-est-total]')).toHaveText(usd(growth));

  await page.reload();
  await expect(page.locator('[data-currency-option="USD"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`#packages [data-inr="${growth}"]`).first()).toHaveText(usd(growth));

  await page.locator('[data-currency-option="INR"]').click();
  await expect(page.locator(`#packages [data-inr="${growth}"]`).first()).toHaveText(inr(growth));
  expect(await page.evaluate(() => localStorage.getItem('aa:currency'))).toBe('INR');
  expect(errors).toEqual([]);
});

test('quote builder totals a known selection and pre-fills the enquiry form', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  await page.goto('/pricing/#estimator');
  const est = page.locator('[data-estimator]');
  await expect(est.locator('input[name="est-package"][value="growth"]')).toBeChecked();

  // Growth already includes basic SEO: shown ticked and locked.
  const seo = est.locator('#est-addon-basic-seo');
  await expect(seo).toBeChecked();
  await expect(seo).toBeDisabled();

  await est.locator('#est-addon-whatsapp-catalogue').check();
  await est.locator('#est-qty-extra-page').fill('2');
  await est.locator('#est-addon-care-plan').check();

  const oneTime = priceOf('growth') + priceOf('whatsapp-catalogue') + 2 * priceOf('extra-page');
  await expect(est.locator('[data-est-total]')).toHaveText(inr(oneTime));
  await expect(est.locator('[data-est-monthly]')).toHaveText(`${inr(priceOf('care-plan'))}/month`);
  await expect(est.locator('#est-addon-extra-page')).toBeChecked();

  // Switching to Starter unlocks basic SEO again and drops the automatic tick.
  await est.locator('label.opt', { hasText: 'Starter' }).click();
  await expect(seo).toBeEnabled();
  await expect(seo).not.toBeChecked();
  await est.locator('label.opt', { hasText: 'Growth' }).click();
  await expect(est.locator('[data-est-total]')).toHaveText(inr(oneTime));

  const wa = await est.locator('[data-est-wa]').getAttribute('href');
  expect(wa).toContain(`https://wa.me/${business.contact.whatsapp}?text=`);
  expect(decodeURIComponent(wa?.split('text=')[1] ?? '')).toContain(inr(oneTime));

  await est.locator('[data-est-send]').click();
  await page.waitForURL(/\/contact\/\?from=quote/);
  const message = page.locator('#contact-message');
  await expect(message).toHaveValue(/Quote request/);
  await expect(message).toHaveValue(new RegExp(inr(oneTime)));
  await expect(page.locator('[data-prefill-note]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('enquiry form submits with fetch and shows server errors inline', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  let calls = 0;
  await page.route('**/api/enquiry', async (route) => {
    calls++;
    const body = new URLSearchParams(route.request().postData() ?? '');
    if (body.get('message')?.includes('ABCPE1234F')) {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, message: 'Invalid', errors: { message: 'Please remove ID, PAN, bank or card numbers from your message.' } })
      });
      return;
    }
    expect(body.get('form')).toBe('contact');
    expect(body.get('consent_service')).toBe('yes');
    expect(body.get('notice_version')).toBe(business.notices.privacyNoticeVersion);
    expect(Number(body.get('started_at'))).toBeGreaterThan(0);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, redirect: '/thanks/' }) });
  });

  await page.goto('/contact/');
  const form = page.locator('form[data-enquiry]');
  // Empty submit: browser validation stops it before any request.
  await form.locator('button[type="submit"]').click();
  expect(calls).toBe(0);

  await form.locator('#contact-name').fill('Test Person');
  await form.locator('#contact-email').fill('test@example.com');
  await form.locator('#contact-message').fill('My PAN is ABCPE1234F');
  await form.locator('#contact-consent-service').check();
  await form.locator('button[type="submit"]').click();
  await expect(form.locator('[data-error-for="message"]')).toBeVisible();
  await expect(form.locator('[data-form-summary]')).toBeVisible();
  await expect(form.locator('#contact-message')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.locator('button[type="submit"] svg')).toHaveCount(1);

  await form.locator('#contact-message').fill('I would like a new website for my shop.');
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/\/thanks\/$/);
  expect(calls).toBe(2);
  // Chrome logs the (expected) 422 response itself; nothing else may appear.
  expect(errors.filter((e) => !/status of 422/.test(e))).toEqual([]);
});

test('keyboard: skip link, mobile menu and Escape', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await withCsp(page);
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();

  const toggle = page.locator('[data-nav-toggle]');
  await toggle.focus();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const nav = page.locator('#site-nav');
  await expect(nav.getByRole('link', { name: 'Pricing' })).toBeVisible();
  await expect(nav.locator('a').first()).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('#site-nav') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  await expect(nav.getByRole('link', { name: 'Pricing' })).toBeHidden();
});

test('keyboard: desktop navigation reaches and follows links', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await withCsp(page);
  await page.goto('/');
  let reached = false;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href'));
    if (href === '/pricing/') {
      reached = true;
      break;
    }
  }
  expect(reached, 'Tab reaches the Pricing link').toBe(true);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/pricing\/$/);
  await expect(page.locator('h1')).toBeVisible();
});

test('keyboard: FAQ answers open with Enter', async ({ page }) => {
  await withCsp(page);
  await page.goto('/faq/');
  const first = page.locator('details.qa').first();
  await expect(first).not.toHaveAttribute('open', '');
  await first.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('open', '');
  await expect(first.locator('.qa__a')).toBeVisible();
});

test('before/after slider works with the keyboard and announces its value', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  await page.goto('/');
  const handle = page.locator('[data-compare-handle]');
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await handle.focus();
  await expect(handle).toHaveAttribute('aria-valuenow', '50');
  await page.keyboard.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '45');
  await page.keyboard.press('End');
  await expect(handle).toHaveAttribute('aria-valuenow', '100');
  await page.keyboard.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow', '0');
  await expect(handle).toHaveAttribute('aria-valuetext', /rebuilt/);
  await expect(page.locator('.compare figcaption, figcaption').first()).toContainText('Illustration');
  expect(errors).toEqual([]);
});

test('with motion allowed, scroll reveal never leaves content hidden', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await withCsp(page);
  const errors = watchConsole(page);
  await page.goto('/');
  for (let y = 0; y < 20; y++) {
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(900);
  const hidden = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]')).filter((el) => Number(getComputedStyle(el).opacity) < 0.99).length
  );
  expect(hidden).toBe(0);
  expect(errors).toEqual([]);
});

test('without JavaScript, pages still show their content and the forms still post', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('#site-nav').getByRole('link', { name: 'Pricing' })).toBeVisible();
  await page.goto('/pricing/');
  await expect(page.locator('#packages [data-inr]').first()).toBeVisible();
  await page.goto('/contact/');
  const form = page.locator('form[data-enquiry]');
  await expect(form).toHaveAttribute('action', '/api/enquiry');
  await expect(form).toHaveAttribute('method', 'post');
  await page.screenshot({ path: join(SHOTS, 'nojs-contact-360.png'), fullPage: true });
  await context.close();
});

test('demo sites load under the combined site + demo CSP', async ({ page }) => {
  // The demos have their own suite (tests/e2e/demos.config.ts); this only checks the headers we ship.
  test.skip(!existsSync(join(DIST, 'demos', 'jeweller', 'index.html')), 'demos not generated');
  await withCsp(page, DEMO_CSP);
  const errors = watchConsole(page);
  for (const demo of ['jeweller', 'clinic', 'shop']) {
    const res = await page.goto(`/demos/${demo}/`, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('data-rights request: ?type= preselects, details become required, posts as data-request', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  const bodies: URLSearchParams[] = [];
  await page.route('**/api/enquiry', async (route) => {
    const body = new URLSearchParams(route.request().postData() ?? '');
    bodies.push(body);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, redirect: '/privacy/request/received/' }) });
  });

  await page.goto('/privacy/request/?type=grievance');
  const form = page.locator('#request-form');
  await expect(form.locator('input[name="request_type"][value="grievance"]')).toBeChecked();
  await expect(form.locator('#dr-message')).toHaveAttribute('required', '');
  await form.locator('label.rtype', { hasText: 'Delete my data' }).click();
  await expect(form.locator('input[name="request_type"][value="erasure"]')).toBeChecked();
  await expect(form.locator('#dr-message')).not.toHaveAttribute('required', '');

  await form.locator('#dr-name').fill('Test Person');
  await form.locator('#dr-email').fill('test@example.com');
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/\/privacy\/request\/received\/$/);
  await expect(page.locator('h1')).toContainText('Request received');

  const sent = bodies[0];
  expect(sent?.get('form')).toBe('data-request');
  expect(sent?.get('request_type')).toBe('erasure');
  expect(sent?.get('notice_version')).toBe(business.notices.privacyNoticeVersion);
  expect(sent?.get('source_page')).toBe('/privacy/request/');
  expect(sent?.has('consent_service')).toBe(false);
  expect(errors).toEqual([]);
});

test('marketing consent can be withdrawn in one step with only a phone number', async ({ page }) => {
  await withCsp(page);
  const errors = watchConsole(page);
  const bodies: URLSearchParams[] = [];
  await page.route('**/api/enquiry', async (route) => {
    bodies.push(new URLSearchParams(route.request().postData() ?? ''));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, redirect: '/privacy/request/received/' }) });
  });

  // Reachable from the privacy notice and the footer.
  await page.goto('/privacy/');
  await expect(page.locator('main a[href="/privacy/request/#withdraw"]').first()).toBeVisible();
  await expect(page.locator('footer a[href="/privacy/request/"]')).toBeVisible();

  await page.goto('/privacy/request/#withdraw');
  const form = page.locator('form#withdraw');
  await form.locator('button[type="submit"]').click();
  expect(bodies).toHaveLength(0); // email or phone needed first
  await form.locator('#wd-phone').fill('98765 43210');
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/\/privacy\/request\/received\/$/);
  expect(bodies[0]?.get('form')).toBe('data-request');
  expect(bodies[0]?.get('request_type')).toBe('withdraw-consent');
  expect(bodies[0]?.get('phone')).toBe('98765 43210');
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ */
/* Built output (dist)                                                 */
/* ------------------------------------------------------------------ */

test.describe('built output', () => {
  const files = existsSync(DIST) ? walk(DIST) : [];
  const html = files.filter((f) => f.endsWith('.html'));
  const own = html.filter((f) => !relative(DIST, f).startsWith(`demos${sep}`));

  test('dist exists', () => {
    expect(own.length).toBeGreaterThanOrEqual(PAGES.length + 1);
  });

  test('no inline scripts (except JSON-LD) and no style attributes or style blocks', () => {
    const problems: string[] = [];
    for (const file of html) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/<script\b([^>]*)>/gi)) {
        const attrs = m[1] ?? '';
        if (/\bsrc=/.test(attrs)) continue;
        if (/type=["']?application\/ld\+json/.test(attrs)) continue;
        problems.push(`${relative(DIST, file)}: inline <script${attrs}>`);
      }
      if (/<style[\s>]/i.test(src)) problems.push(`${relative(DIST, file)}: <style> block`);
      if (/\sstyle\s*=/i.test(src)) problems.push(`${relative(DIST, file)}: style= attribute`);
      if (/\son[a-z]+\s*=\s*["']/i.test(src.replace(/<script\b[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi, ''))) {
        problems.push(`${relative(DIST, file)}: inline event handler`);
      }
    }
    expect(problems).toEqual([]);
  });

  test('no banned or placeholder text anywhere in dist', () => {
    const banned = [
      'aacreations@gmail.com',
      'XXXXX',
      'Most picked',
      '₹80,000',
      '60% of local',
      'Trusted by',
      'DPDP compliant',
      'fully secure',
      'ISO certified',
      'ISO compliant',
      '27001 certified',
      '27001 compliant'
    ];
    const problems: string[] = [];
    for (const file of files) {
      if (!/\.(html|js|css|xml|txt|json|svg)$/.test(file)) continue;
      const src = readFileSync(file, 'utf8');
      for (const b of banned) if (src.toLowerCase().includes(b.toLowerCase())) problems.push(`${relative(DIST, file)}: "${b}"`);
    }
    // TODO(real-content) may appear in HTML comments only, never in rendered text or attributes.
    for (const file of own) {
      const visible = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
      if (visible.includes('TODO(real-content)')) problems.push(`${relative(DIST, file)}: TODO(real-content) outside a comment`);
    }
    expect(problems).toEqual([]);
  });

  test('internal pricing figures never ship to the browser', () => {
    const leaks = files
      .filter((f) => /\.(js|html)$/.test(f))
      .filter((f) => /costRatePerHour|estHours|"internal"\s*:/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(DIST, f));
    expect(leaks).toEqual([]);
  });

  test('every page has a unique title and description, canonical URLs and Open Graph tags', () => {
    const titles = new Map<string, string>();
    const descriptions = new Map<string, string>();
    const problems: string[] = [];
    for (const file of own) {
      const rel = relative(DIST, file);
      const src = readFileSync(file, 'utf8');
      const title = /<title>([^<]+)<\/title>/.exec(src)?.[1] ?? '';
      const desc = /<meta name="description" content="([^"]+)"/.exec(src)?.[1] ?? '';
      if (!title) problems.push(`${rel}: no title`);
      if (!desc) problems.push(`${rel}: no description`);
      if (titles.has(title)) problems.push(`${rel}: title also used by ${titles.get(title)}`);
      if (descriptions.has(desc)) problems.push(`${rel}: description also used by ${descriptions.get(desc)}`);
      titles.set(title, rel);
      descriptions.set(desc, rel);
      const noindex = src.includes('name="robots" content="noindex');
      const canonical = /<link rel="canonical" href="([^"]+)"/.exec(src)?.[1];
      if (!noindex && !canonical?.startsWith(business.site.url)) problems.push(`${rel}: canonical ${canonical}`);
      for (const tag of ['og:title', 'og:description', 'og:image', 'og:site_name', 'og:locale', 'og:image:alt']) {
        if (!src.includes(`property="${tag}"`)) problems.push(`${rel}: missing ${tag}`);
      }
      if (!src.includes('name="twitter:card"')) problems.push(`${rel}: missing twitter:card`);
      if (!src.includes('<main id="main"')) problems.push(`${rel}: missing <main id="main">`);
    }
    expect(problems).toEqual([]);
  });

  test('JSON-LD parses and describes the business without empty fields', () => {
    const home = readFileSync(join(DIST, 'index.html'), 'utf8');
    const blocks = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1] ?? '{}') as Record<string, unknown>);
    const graph = (blocks[0]?.['@graph'] ?? []) as Array<Record<string, unknown>>;
    const svc = graph.find((n) => n['@type'] === 'ProfessionalService');
    expect(svc?.priceRange).toBe('₹₹');
    expect(svc?.areaServed).toBeTruthy();
    expect(JSON.stringify(svc?.address)).not.toContain('streetAddress');
    for (const node of graph) if ('sameAs' in node) expect((node.sameAs as unknown[]).length).toBeGreaterThan(0);

    const faq = readFileSync(join(DIST, 'faq', 'index.html'), 'utf8');
    expect(faq).toContain('"@type":"FAQPage"');
  });

  test('sitemap and robots.txt', () => {
    const sitemap = readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).toContain(`<loc>${business.site.url}/pricing/</loc>`);
    expect(sitemap).toContain('<lastmod>');
    for (const excluded of ['/thanks/', '/404', '/enquiry-error/', '/demos/', '/privacy/request/received/']) expect(sitemap).not.toContain(excluded);
    for (const path of ['/insights/', '/privacy/request/', '/security/', ...INSIGHTS.map((p) => `/insights/${p.id}/`)]) {
      expect(sitemap).toContain(`<loc>${business.site.url}${path}</loc>`);
    }
    const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
    expect(robots).toContain(`Sitemap: ${business.site.url}/sitemap-index.xml`);
    expect(robots).not.toMatch(/tools|leads|invoice|internal|studio|api/i);
  });

  test('Netlify Forms definition lists exactly the stored fields', () => {
    const contact = readFileSync(join(DIST, 'contact', 'index.html'), 'utf8');
    const form = /<form name="enquiry"[\s\S]*?<\/form>/.exec(contact)?.[0] ?? '';
    expect(form).toContain('data-netlify="true"');
    expect(form).toContain('netlify-honeypot="bot-field"');
    const names = [...form.matchAll(/name="([^"]+)"/g)].map((m) => m[1]).filter((n) => n !== 'enquiry' && n !== 'form-name' && n !== 'bot-field');
    expect(names).toEqual([
      'name',
      'phone',
      'email',
      'business',
      'website',
      'message',
      'form',
      'request_type',
      'consent_service',
      'consent_marketing',
      'notice_version',
      'submitted_at',
      'source_page'
    ]);
  });

  test('brand images exist at the declared sizes', () => {
    const size = (file: string) => {
      const buf = readFileSync(join(DIST, file));
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    };
    expect(size('og-image.png')).toEqual({ w: 1200, h: 630 });
    expect(size('logo-512.png')).toEqual({ w: 512, h: 512 });
    expect(size('apple-touch-icon.png')).toEqual({ w: 180, h: 180 });
    expect(size('favicon-32.png')).toEqual({ w: 32, h: 32 });
    expect(size('icon-192.png')).toEqual({ w: 192, h: 192 });
    expect(size('icon-512.png')).toEqual({ w: 512, h: 512 });
    expect(size('icon-maskable-512.png')).toEqual({ w: 512, h: 512 });
    expect(existsSync(join(DIST, 'favicon.svg'))).toBe(true);
  });

  test('every inner page has BreadcrumbList JSON-LD starting at Home', () => {
    const problems: string[] = [];
    for (const file of own) {
      const rel = relative(DIST, file);
      if (rel === 'index.html') continue;
      const blocks = [...readFileSync(file, 'utf8').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
        (m) => JSON.parse(m[1] ?? '{}') as Record<string, unknown>
      );
      const nodes = blocks.flatMap((b) => ((b['@graph'] as Array<Record<string, unknown>> | undefined) ?? [b]));
      const crumbs = nodes.find((n) => n['@type'] === 'BreadcrumbList');
      const items = (crumbs?.itemListElement ?? []) as Array<{ position: number; name: string; item?: string }>;
      if (items.length < 2) problems.push(`${rel}: no breadcrumb trail`);
      else if (items[0]?.item !== `${business.site.url}/`) problems.push(`${rel}: breadcrumb does not start at Home`);
    }
    expect(problems).toEqual([]);
  });

  test('insight articles carry Article JSON-LD and the RSS feed lists every post', () => {
    for (const post of INSIGHTS) {
      const src = readFileSync(join(DIST, 'insights', post.id, 'index.html'), 'utf8');
      expect(src).toContain('"@type":"Article"');
      expect(src).toContain('property="og:type" content="article"');
      expect(src).toContain('property="article:published_time"');
    }
    const rss = readFileSync(join(DIST, 'rss.xml'), 'utf8');
    expect(rss.startsWith('<?xml')).toBe(true);
    expect(rss).toContain('<rss version="2.0"');
    expect([...rss.matchAll(/<item>/g)]).toHaveLength(INSIGHTS.length);
    for (const post of INSIGHTS) expect(rss).toContain(`<link>${business.site.url}/insights/${post.id}/</link>`);
    expect(rss).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/);
  });

  test('security.txt follows RFC 9116 and points at the policy page', () => {
    const txt = readFileSync(join(DIST, '.well-known', 'security.txt'), 'utf8');
    expect(txt).toContain(`Contact: mailto:${business.contact.email}`);
    expect(txt).toContain('Preferred-Languages: en, hi');
    expect(txt).toContain(`Policy: ${business.site.url}/security/`);
    expect(txt).toContain(`Canonical: ${business.site.url}/.well-known/security.txt`);
    const expires = /^Expires: (\S+)$/m.exec(txt)?.[1] ?? '';
    const days = (Date.parse(expires) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(300);
    expect(days).toBeLessThanOrEqual(366);
  });

  test('web app manifest parses and its icons exist', () => {
    const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8')) as {
      name: string;
      start_url: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) expect(existsSync(join(DIST, icon.src)), icon.src).toBe(true);
    const home = readFileSync(join(DIST, 'index.html'), 'utf8');
    expect(home).toContain('<link rel="manifest" href="/manifest.webmanifest"');
  });

  test('no analytics, tracking or verification tags unless configured', () => {
    const problems: string[] = [];
    for (const file of own) {
      const src = readFileSync(file, 'utf8');
      if (/googletagmanager|google-analytics|gtag\(|plausible|clarity\.ms|facebook\.net|hotjar/i.test(src)) problems.push(`${relative(DIST, file)}: tracker`);
      if (!process.env.PUBLIC_GOOGLE_SITE_VERIFICATION && src.includes('google-site-verification')) problems.push(`${relative(DIST, file)}: google verification`);
      if (!process.env.PUBLIC_BING_SITE_VERIFICATION && src.includes('msvalidate.01')) problems.push(`${relative(DIST, file)}: bing verification`);
    }
    expect(problems).toEqual([]);
  });
});
