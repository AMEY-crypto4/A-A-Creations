import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { basketMessage } from '@aa/core';
import { generateSite, generateSiteWithReport, CSP_HEADER } from '../src/index.ts';
import type { GeneratedFile } from '../src/types.ts';
import { jewellerSpec, htmlFiles, text, inlineScripts, jsonLdBlocks, tagsOf, XSS } from './fixtures.ts';

const NOW = new Date('2026-12-01T10:00:00Z');

// 1x1 PNG.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

let assets = '';
beforeAll(async () => {
  assets = await mkdtemp(join(tmpdir(), 'sitegen-assets-'));
  await mkdir(join(assets, 'images'), { recursive: true });
  await writeFile(join(assets, 'images', 'ring.png'), PNG);
  await writeFile(join(assets, 'images', 'fake.png'), 'this is not a png');
  await writeFile(join(assets, 'images', 'evil.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  await writeFile(join(assets, 'secret.png'), PNG);
});
afterAll(async () => {
  if (assets) await rm(assets, { recursive: true, force: true });
});

describe('generateSite: pages and files', () => {
  it('builds the expected files in preview mode', async () => {
    const files = await generateSite(jewellerSpec(), { now: NOW });
    const paths = files.map((f) => f.path);
    for (const p of ['index.html', 'catalogue.html', 'privacy.html', '404.html', 'assets/site.css', 'assets/site.js', 'favicon.svg', '_headers', 'netlify.toml', 'README.txt', 'catalogue.csv']) {
      expect(paths, p).toContain(p);
    }
    expect(paths).not.toContain('sitemap.xml');
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) expect(p).not.toMatch(/^\/|\.\.|\\/);
    for (const f of htmlFiles(files)) expect(f.content, f.path).toContain('<meta name="robots" content="noindex');
    expect(text(files, 'index.html')).toContain('Website by');
    expect(text(files, 'index.html')).toContain('A&amp;A Creations');
  });

  it('omits empty sections and the catalogue page when there are no items', async () => {
    const s = jewellerSpec();
    s.catalogue!.items = [];
    delete s.sections!.faq;
    const files = await generateSite(s, { now: NOW });
    expect(files.map((f) => f.path)).not.toContain('catalogue.html');
    const index = text(files, 'index.html');
    expect(index).not.toContain('id="faq"');
    expect(index).not.toContain('catalogue.html');
    expect(index).not.toContain('id="testimonials"');
  });

  it('shows only trust points from the spec', async () => {
    const s = jewellerSpec();
    delete s.business.trustPoints;
    const index = text(await generateSite(s, { now: NOW }), 'index.html');
    expect(index).not.toContain('BIS');
    expect(index).not.toContain('class="trust"');
    const withTrust = text(await generateSite(jewellerSpec(), { now: NOW }), 'index.html');
    expect(withTrust).toContain('BIS hallmarked gold');
  });

  it('never leaks hidden prices in on-request mode', async () => {
    const files = await generateSite(jewellerSpec(), { now: NOW });
    const cat = text(files, 'catalogue.html');
    expect(cat).not.toContain('25000');
    expect(cat).not.toContain('25,000');
    expect(cat).not.toContain('data-price="');
    expect(text(files, 'catalogue.csv')).not.toContain('25000');
  });

  it('shows prices in shown mode', async () => {
    const s = jewellerSpec();
    s.catalogue!.priceMode = 'shown';
    const cat = text(await generateSite(s, { now: NOW }), 'catalogue.html');
    expect(cat).toContain('data-price="25000"');
    expect(cat).toContain('₹25,000');
  });

  it('basket data attributes match basketMessage() in @aa/core', async () => {
    const cat = text(await generateSite(jewellerSpec(), { now: NOW }), 'catalogue.html');
    const [head, , tail] = basketMessage('Test Jewellers', [], 'design').split('\n');
    expect(cat).toContain(`data-head="${head!.replace(/'/g, '&#39;')}"`);
    expect(cat).toContain(`data-tail="${tail}"`);
    expect(cat).toContain('data-wa="918454021541"');
    expect(cat).toContain('data-prefix=""');
  });

  it('demo sites get the banner, noindex, demo prefix and no sitemap', async () => {
    const s = jewellerSpec();
    s.demo = true;
    const files = await generateSite(s, { now: NOW });
    const index = text(files, 'index.html');
    expect(index).toContain('Demo website for a fictional business, built by A&amp;A Creations.');
    expect(index).toContain('content="noindex');
    expect(index).toContain(encodeURIComponent('[Demo] I saw your jeweller demo'));
    expect(files.map((f) => f.path)).not.toContain('sitemap.xml');
  });
});

describe('generateSite: modes', () => {
  it('production refuses a missing siteUrl', async () => {
    await expect(generateSite(jewellerSpec(), { mode: 'production', now: NOW })).rejects.toThrow(/seo\.siteUrl/);
  });

  it('production refuses an http siteUrl', async () => {
    const s = jewellerSpec();
    s.seo = { ...s.seo, siteUrl: 'http://www.example.in' };
    await expect(generateSite(s, { mode: 'production', now: NOW })).rejects.toThrow(/https/);
  });

  it('production writes canonical, sitemap and robots and is indexable', async () => {
    const s = jewellerSpec();
    s.seo = { ...s.seo, siteUrl: 'https://www.example.in' };
    const files = await generateSite(s, { mode: 'production', now: NOW });
    const index = text(files, 'index.html');
    expect(index).not.toContain('noindex');
    expect(index).toContain('<link rel="canonical" href="https://www.example.in/">');
    expect(index).toContain('http-equiv="Content-Security-Policy"');
    expect(text(files, 'sitemap.xml')).toContain('<loc>https://www.example.in/catalogue.html</loc>');
    expect(text(files, 'robots.txt')).toContain('Sitemap: https://www.example.in/sitemap.xml');
    expect(text(files, '404.html')).toContain('noindex');
  });

  it('rejects an invalid spec with every error listed', async () => {
    const s = jewellerSpec() as unknown as Record<string, any>;
    s.slug = 'Bad Slug';
    s.theme.primary = 'nope';
    await expect(generateSite(s as never)).rejects.toThrow(/Invalid site spec:[\s\S]*slug[\s\S]*theme\.primary/);
  });
});

describe('generateSite: escaping and CSP', () => {
  async function hostile(): Promise<GeneratedFile[]> {
    const s = jewellerSpec();
    s.business.name = `Evil ${XSS}`;
    s.business.tagline = XSS;
    s.business.about = XSS;
    s.business.address = XSS;
    s.business.hours = [{ days: XSS, time: XSS }];
    s.business.trustPoints = [XSS];
    s.sections = {
      services: [{ title: XSS, description: XSS }],
      team: [{ name: XSS, role: XSS, bio: XSS }],
      testimonials: [{ quote: XSS, author: XSS, source: XSS }],
      faq: [{ q: XSS, a: XSS }]
    };
    s.catalogue!.categories = [XSS];
    s.catalogue!.items = [{ code: 'X-1', name: XSS, category: XSS, description: XSS, badge: 'x</script>', attrs: { [`k${XSS}`.slice(0, 40)]: XSS } }];
    s.seo = { description: `</script><script>alert(3)</script>` };
    return generateSite(s, { now: NOW });
  }

  it('escapes hostile text everywhere in HTML', async () => {
    for (const f of htmlFiles(await hostile())) {
      const h = f.content as string;
      expect(h, f.path).not.toContain('<script>alert');
      expect(h, f.path).not.toContain('<img src=x');
      for (const tag of tagsOf(h)) expect(tag, f.path).not.toMatch(/\son[a-z]+\s*=/i);
    }
    expect(text(await hostile(), 'index.html')).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&gt;');
  });

  it('keeps JSON-LD inside its script element and valid JSON', async () => {
    const index = text(await hostile(), 'index.html');
    const blocks = jsonLdBlocks(index);
    expect(blocks.length).toBe(1);
    const json = blocks[0]!;
    expect(json).not.toMatch(/<\/script/i);
    expect(json).not.toContain('<!--');
    const data = JSON.parse(json) as Record<string, unknown>;
    expect(data['@type']).toBe('JewelryStore');
    expect(String(data.name)).toContain('<script>alert(1)</script>');
  });

  it('has no inline scripts, style attributes or event handlers in any page', async () => {
    for (const files of [await hostile(), await generateSite(jewellerSpec(), { now: NOW })]) {
      for (const f of htmlFiles(files)) {
        const h = f.content as string;
        expect(inlineScripts(h), f.path).toEqual([]);
        expect(h, f.path).not.toMatch(/<style[\s>]/i);
        for (const tag of tagsOf(h)) {
          expect(tag, f.path).not.toMatch(/\sstyle\s*=/i);
          expect(tag, f.path).not.toMatch(/\son[a-z]+\s*=/i);
        }
        expect(h, f.path).not.toMatch(/javascript:/i);
        expect(h, f.path).toContain('<script src="assets/site.js');
      }
    }
  });

  it('ships the strict CSP in _headers and netlify.toml', async () => {
    const files = await generateSite(jewellerSpec(), { now: NOW });
    expect(text(files, '_headers')).toContain(CSP_HEADER);
    expect(text(files, 'netlify.toml')).toContain(CSP_HEADER);
    expect(CSP_HEADER).toContain("script-src 'self'");
    expect(CSP_HEADER).not.toContain('unsafe-inline');
  });
});

describe('generateSite: assets', () => {
  it('copies referenced images and uses placeholders, with warnings, for missing or bad ones', async () => {
    const s = jewellerSpec();
    s.catalogue!.items[0]!.image = 'images/ring.png';
    s.catalogue!.items[1]!.image = 'images/missing.jpg';
    s.catalogue!.items[2]!.image = 'images/fake.png';
    s.sections!.gallery = [{ image: 'images/evil.svg', alt: 'Evil' }];
    const warnings: string[] = [];
    const { files } = await generateSiteWithReport(s, { assetsDir: assets, now: NOW, onWarning: (w) => warnings.push(w) });
    const paths = files.map((f) => f.path);
    expect(paths).toContain('images/ring.png');
    expect(paths).not.toContain('images/missing.jpg');
    expect(paths).not.toContain('images/fake.png');
    expect(paths).not.toContain('images/evil.svg');
    expect(paths).not.toContain('secret.png');
    const w = warnings.join('\n');
    expect(w).toContain('images/missing.jpg');
    expect(w).toContain('images/fake.png');
    expect(w).toContain('images/evil.svg');
    const cat = text(files, 'catalogue.html');
    expect(cat).toContain('src="images/ring.png"');
    expect(cat).toMatch(/src="assets\/ph\/[a-z]+-[a-z0-9-]+\.svg"/);
    for (const p of paths.filter((x) => x.startsWith('assets/ph/'))) expect(text(files, p)).toContain('<svg');
  });

  it('only copies referenced files and never more than the spec names', async () => {
    const s = jewellerSpec();
    s.catalogue!.items[0]!.image = 'images/ring.png';
    const files = await generateSite(s, { assetsDir: assets, now: NOW });
    const copied = files.filter((f) => f.path.startsWith('images/')).map((f) => f.path);
    expect(copied).toEqual(['images/ring.png']);
  });

  it('warns, not throws, when no assets folder is given', async () => {
    const s = jewellerSpec();
    s.catalogue!.items[0]!.image = 'images/ring.png';
    const { files, warnings } = await generateSiteWithReport(s, { now: NOW });
    expect(files.map((f) => f.path)).not.toContain('images/ring.png');
    expect(warnings.join('\n')).toContain('no assets folder');
  });
});
