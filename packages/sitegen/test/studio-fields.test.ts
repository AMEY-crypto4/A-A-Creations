// Optional spec fields added for the Studio site editor: business.logo, seo.title, seo.keywords and
// catalogue.askLabel. Each is optional, validated, escaped and leaves older specs unchanged.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateSite, validateSpec } from '../src/index.ts';
import { jewellerSpec, jsonLdBlocks, text, XSS } from './fixtures.ts';

const NOW = new Date('2026-12-01T10:00:00Z');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

let assets = '';
beforeAll(async () => {
  assets = await mkdtemp(join(tmpdir(), 'sitegen-fields-'));
  await mkdir(join(assets, 'images'), { recursive: true });
  await writeFile(join(assets, 'images', 'logo.png'), PNG);
  await writeFile(join(assets, 'images', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#123"/></svg>');
});
afterAll(async () => {
  if (assets) await rm(assets, { recursive: true, force: true });
});

describe('studio fields: validation', () => {
  it('accepts and normalises the new optional fields', () => {
    const s = jewellerSpec();
    s.business.logo = 'images/logo.png';
    s.seo = { ...s.seo, title: '  Test Jewellers · Gold in Andheri ', keywords: [' gold jewellery Andheri ', 'bridal sets Mumbai'] };
    s.catalogue!.askLabel = ' Ask on WhatsApp ';
    const v = validateSpec(s);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.spec.business.logo).toBe('images/logo.png');
    expect(v.spec.seo?.title).toBe('Test Jewellers · Gold in Andheri');
    expect(v.spec.seo?.keywords).toEqual(['gold jewellery Andheri', 'bridal sets Mumbai']);
    expect(v.spec.catalogue?.askLabel).toBe('Ask on WhatsApp');
  });

  it('rejects unsafe or oversized values with clear paths', () => {
    const s = jewellerSpec() as unknown as Record<string, any>;
    s.business.logo = '../secret.png';
    s.seo = { title: 'x'.repeat(71), keywords: Array.from({ length: 11 }, (_, i) => `k${i}`) };
    s.catalogue.askLabel = 'y'.repeat(31);
    const v = validateSpec(s);
    expect(v.ok).toBe(false);
    if (v.ok) return;
    const all = v.errors.join('\n');
    expect(all).toMatch(/business\.logo "\.\.\/secret\.png"/);
    expect(all).toMatch(/seo\.title is too long/);
    expect(all).toMatch(/seo\.keywords has 11 entries/);
    expect(all).toMatch(/catalogue\.askLabel is too long/);
  });

  it('rejects a logo that is not an image path', () => {
    const s = jewellerSpec();
    s.business.logo = 'images/logo.html';
    const v = validateSpec(s);
    expect(v.ok).toBe(false);
  });
});

describe('studio fields: rendering', () => {
  it('uses the logo in the header and JSON-LD, and copies it', async () => {
    const s = jewellerSpec();
    s.business.logo = 'images/logo.svg';
    s.seo = { ...s.seo, siteUrl: 'https://www.test-jewellers.in' };
    const files = await generateSite(s, { assetsDir: assets, now: NOW, mode: 'production' });
    expect(files.map((f) => f.path)).toContain('images/logo.svg');
    const home = text(files, 'index.html');
    expect(home).toContain('<img class="brand-logo" src="images/logo.svg" alt="" height="36">');
    const ld = JSON.parse(jsonLdBlocks(home)[0] ?? '{}') as Record<string, unknown>;
    expect(ld.logo).toBe('https://www.test-jewellers.in/images/logo.svg');
  });

  it('falls back to the monogram when the logo file is missing', async () => {
    const s = jewellerSpec();
    s.business.logo = 'images/missing.png';
    const files = await generateSite(s, { assetsDir: assets, now: NOW });
    expect(text(files, 'index.html')).toContain('<img src="favicon.svg" alt="" width="36" height="36">');
  });

  it('uses seo.title on the home page only and escapes it', async () => {
    const s = jewellerSpec();
    s.seo = { ...s.seo, title: `Gold ${XSS}` };
    const files = await generateSite(s, { now: NOW });
    const home = text(files, 'index.html');
    expect(home).toMatch(/<title>Gold &lt;script&gt;/);
    expect(home).not.toContain('<script>alert(1)');
    expect(text(files, 'catalogue.html')).not.toContain('<title>Gold');
  });

  it('writes keywords as a meta tag and in JSON-LD, escaped', async () => {
    const s = jewellerSpec();
    s.seo = { ...s.seo, keywords: ['gold jewellery Andheri', `"><script>x</script>`] };
    const files = await generateSite(s, { now: NOW });
    const home = text(files, 'index.html');
    expect(home).toContain('<meta name="keywords" content="gold jewellery Andheri, &quot;&gt;&lt;script&gt;x&lt;/script&gt;">');
    const ld = JSON.parse(jsonLdBlocks(home)[0] ?? '{}') as Record<string, unknown>;
    expect(String(ld.keywords)).toContain('gold jewellery Andheri');
    expect(text(files, 'catalogue.html')).not.toContain('name="keywords"');
  });

  it('uses catalogue.askLabel on item buttons and the detail view', async () => {
    const s = jewellerSpec();
    s.catalogue!.askLabel = 'Ask on WhatsApp';
    const files = await generateSite(s, { now: NOW });
    const cat = text(files, 'catalogue.html');
    expect(cat).toContain('<span class="wa-label">Ask on WhatsApp</span>');
    expect(cat).not.toContain('<span class="wa-label">Enquire</span>');
    expect(cat).toMatch(/data-detail-wa[^>]*>.*Ask on WhatsApp<\/a>/);
  });

  it('leaves older specs unchanged (no keywords tag, default labels)', async () => {
    const files = await generateSite(jewellerSpec(), { now: NOW });
    const home = text(files, 'index.html');
    expect(home).not.toContain('name="keywords"');
    expect(home).toContain('<title>Test Jewellers · Jeweller in Mumbai</title>');
    expect(text(files, 'catalogue.html')).toContain('<span class="wa-label">Enquire</span>');
  });
});
