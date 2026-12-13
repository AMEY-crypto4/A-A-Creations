// generateSite: ClientSiteSpec -> list of files for a complete static site.
import type { ClientSiteSpec } from '@aa/core';
import { business as aa, getIndustry } from '@aa/core';
import { collectImages } from './assets.ts';
import { catalogueToCsv } from './csv.ts';
import { getPreset } from './presets.ts';
import { buildGroups, cataloguePage, CSP_HEADER, homePage, notFoundPage, privacyPage, type Ctx } from './render.ts';
import { buildCss, fontBundle, shortHash, siteJs } from './static.ts';
import { faviconSvg, heroSvg, placeholderSvg } from './svg.ts';
import { buildPalette } from './theme.ts';
import type { GeneratedFile, GenerateOptions } from './types.ts';
import { validateSpec } from './validate.ts';

export interface GenerateReport {
  files: GeneratedFile[];
  warnings: string[];
}

function headersFile(): string {
  return [
    '# Security headers for Netlify and Cloudflare Pages (both read this file).',
    '/*',
    `  Content-Security-Policy: ${CSP_HEADER}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
    '  X-Frame-Options: DENY',
    '  Cross-Origin-Opener-Policy: same-origin',
    '/assets/fonts/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    ''
  ].join('\n');
}

function netlifyToml(): string {
  return [
    '# Netlify settings for this static site. Publish this folder as it is: there is no build step.',
    '# The same security headers are in _headers (used by Cloudflare Pages and Netlify).',
    '[build]',
    '  publish = "."',
    '',
    '[[headers]]',
    '  for = "/*"',
    '  [headers.values]',
    `    Content-Security-Policy = "${CSP_HEADER}"`,
    '    X-Content-Type-Options = "nosniff"',
    '    Referrer-Policy = "strict-origin-when-cross-origin"',
    '    Permissions-Policy = "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()"',
    '    X-Frame-Options = "DENY"',
    '    Cross-Origin-Opener-Policy = "same-origin"',
    ''
  ].join('\n');
}

function readme(ctx: Ctx, files: GeneratedFile[]): string {
  const s = ctx.spec;
  const has = (p: string) => files.some((f) => f.path === p);
  const hasImages = files.some((f) => !f.path.startsWith('assets/') && /\.(jpe?g|png|webp|svg|avif)$/i.test(f.path) && f.path !== 'favicon.svg');
  const hasFonts = files.some((f) => f.path.startsWith('assets/fonts/'));
  const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(ctx.now);
  const attrs = ctx.industry?.catalogue.attributes ?? [];
  const lines = [
    `${s.business.name}: website files`,
    `Made by ${aa.brand.name} on ${date}.`,
    '',
    'WHAT IS IN THIS FOLDER',
    '  index.html       Home page',
    ...(has('catalogue.html') ? [`  catalogue.html   ${ctx.preset.catalogueTitle} (${ctx.groups.reduce((n, g) => n + g.items.length, 0)} ${ctx.itemLabel}s)`] : []),
    '  privacy.html     Privacy notice. Please read it: you are responsible for it.',
    '  404.html         Shown when someone opens a broken link',
    '  favicon.svg      The little icon in the browser tab',
    '  assets/          Stylesheet, script, illustrations' + (hasFonts ? ' and fonts' : ''),
    ...(hasImages ? ['  images/          Your photos'] : []),
    ...(has('catalogue.csv') ? ['  catalogue.csv    Your catalogue as a spreadsheet (see below)'] : []),
    '  _headers         Security settings for Netlify and Cloudflare Pages',
    '  netlify.toml     Settings for Netlify',
    ...(has('sitemap.xml') ? ['  robots.txt, sitemap.xml   Help search engines find your pages'] : []),
    '',
    'WHO OWNS WHAT',
    '  - Once paid in full, you own this website and the content made for you.',
    '  - Your name, logo, photos, text, prices and catalogue always stay yours.',
    ...(hasFonts ? ['  - The fonts in assets/fonts are free fonts under the SIL Open Font License (the licence files are next to them).'] : []),
    '  - Keep your domain name and hosting account in your own name, so you are never locked in.',
    '',
    'UPDATING YOUR CATALOGUE',
    '  1. Open catalogue.csv in Excel or Google Sheets (or ask us for a fresh template).',
    '  2. One row per item. Columns:',
    '       code         A short unique code, e.g. RG-104. Customers send it to you on WhatsApp.',
    '       name         What customers see, e.g. "Floral gold ring".',
    '       category     e.g. ' + (ctx.industry?.catalogue.categories.slice(0, 3).join(', ') || 'Rings, Bags, Consultations') + '.',
    '       price        Numbers only, in rupees. Leave empty for "price on request".',
    '       mrp          Only if it was a real earlier price. Shown crossed out.',
    '       description  One or two short sentences.',
    '       image        The photo file name, e.g. rg-104.jpg. Send the photo with the sheet (JPG, PNG or WebP, under 5 MB).',
    '       badge        Optional short label: New, Offer, Bridal...',
    '       in_stock     yes or no.',
    ...(attrs.length ? [`       ${attrs.join(', ')}   Extra columns like these become item details and filters.`] : ['       Any extra column (size, colour...) becomes an item detail and a filter.']),
    `  3. Save as "CSV UTF-8" and send it, with any new photos, to ${aa.brand.name} on WhatsApp (${aa.contact.phoneDisplay}).`,
    '     We check it, rebuild the site and publish it.',
    '',
    'HOSTING',
    '  The site is plain HTML, CSS and JavaScript: no database, no plugins, nothing to update.',
    '  It works on any static host (Netlify, Cloudflare Pages, GitHub Pages, your own server).',
    '  Upload the whole folder. Keep _headers / netlify.toml: they switch on security headers',
    '  (Content-Security-Policy and others) that block injected scripts.',
    '',
    'PRIVACY',
    '  The website itself collects no personal data: no forms, no cookies, no analytics, no trackers.',
    ...(ctx.basketOn ? [`  The ${ctx.preset.basketName.toLowerCase()} is stored only in the visitor's own browser until they send it on WhatsApp.`] : []),
    '  Enquiries reach you on WhatsApp, phone or email. For those, you are the "Data Fiduciary" under',
    '  India\'s Digital Personal Data Protection Act, 2023: use them only to reply, and delete them when',
    '  someone asks. If you add anything that collects data (a form, analytics, online payments),',
    '  the privacy notice must be updated first.',
    '',
    'NEED A CHANGE?',
    `  ${aa.brand.name}: ${aa.contact.phoneDisplay} (WhatsApp), ${aa.contact.email}, ${aa.site.url}`,
    ''
  ];
  return lines.join('\r\n');
}

function sitemap(siteUrl: string, pages: string[], now: Date): string {
  const day = now.toISOString().slice(0, 10);
  const urls = pages.map((p) => `  <url><loc>${siteUrl}${p === 'index.html' ? '' : p}</loc><lastmod>${day}</lastmod></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export async function generateSiteWithReport(spec: ClientSiteSpec, opts: GenerateOptions = {}): Promise<GenerateReport> {
  const result = validateSpec(spec);
  if (!result.ok) throw new Error(`Invalid site spec:\n- ${result.errors.join('\n- ')}`);
  const s = result.spec;
  const mode = opts.mode ?? 'preview';
  if (mode !== 'production' && mode !== 'preview') throw new Error(`mode must be "production" or "preview" (got "${String(mode)}")`);
  const warnings: string[] = [];
  const warn = (m: string) => {
    warnings.push(m);
    opts.onWarning?.(m);
  };
  result.warnings.forEach(warn);

  let siteUrl = s.seo?.siteUrl ?? '';
  if (siteUrl && !siteUrl.endsWith('/')) siteUrl += '/';
  if (mode === 'production') {
    if (!siteUrl) throw new Error('A production build needs seo.siteUrl: the final public address, e.g. https://www.sharmajewellers.in. Use mode "preview" until the domain is ready.');
    if (!siteUrl.startsWith('https://')) throw new Error(`seo.siteUrl must start with https:// for a production build (got ${siteUrl})`);
  }
  const now = opts.now ?? new Date();
  const industry = getIndustry(s.industry);
  const preset = getPreset(s.industry);
  const style = s.theme.style ?? preset.defaultStyle;
  const palette = buildPalette(s.theme.primary, s.theme.accent, style);
  const itemLabel = (s.catalogue?.itemLabel || industry?.catalogue.itemLabel || 'item').toLowerCase();
  const priceMode = s.catalogue?.priceMode ?? industry?.catalogue.priceMode ?? preset.priceModeFallback;
  const wa = s.business.whatsapp ?? '';
  const items = s.catalogue?.enabled ? s.catalogue.items : [];
  const catalogueOn = items.length > 0;
  const basketOn = catalogueOn && preset.basket && !!wa;

  const referenced = [
    ...items.map((i) => i.image ?? ''),
    ...(s.sections?.gallery ?? []).map((g) => g.image),
    ...(s.sections?.team ?? []).map((t) => t.image ?? ''),
    s.business.logo ?? ''
  ].filter(Boolean);
  const images = await collectImages(referenced, opts.assetsDir);
  images.warnings.forEach(warn);

  const fonts = await fontBundle(style);
  fonts.warnings.forEach(warn);
  const css = await buildCss(palette, fonts.css);
  const js = await siteJs();

  const base: Omit<Ctx, 'groups'> = {
    spec: s,
    industry,
    preset,
    palette,
    mode,
    noindex: mode === 'preview' || s.demo === true,
    demo: s.demo === true,
    siteUrl,
    now,
    itemLabel,
    priceMode,
    wa,
    tel: s.business.phoneE164 ?? '',
    catalogueOn,
    basketOn,
    images: images.available,
    placeholders: new Map(),
    heroKind: preset.placeholder,
    cssHref: `assets/site.css?v=${shortHash(css)}`,
    jsHref: `assets/site.js?v=${shortHash(js)}`,
    fontPreload: fonts.preload,
    warn
  };
  const ctx: Ctx = { ...base, groups: buildGroups(base, items) };

  const files: GeneratedFile[] = [];
  files.push({ path: 'index.html', content: homePage(ctx) });
  if (catalogueOn) files.push({ path: 'catalogue.html', content: cataloguePage(ctx) });
  files.push({ path: 'privacy.html', content: privacyPage(ctx) });
  const root404 = mode === 'production' ? new URL(siteUrl).pathname : '';
  files.push({ path: '404.html', content: notFoundPage(ctx, root404) });

  files.push({ path: 'assets/site.css', content: css });
  files.push({ path: 'assets/site.js', content: js });
  files.push({ path: 'assets/hero.svg', content: heroSvg(ctx.heroKind, palette) });
  for (const [path, req] of [...ctx.placeholders.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    files.push({ path, content: placeholderSvg(req, palette) });
  }
  files.push({ path: 'favicon.svg', content: faviconSvg(s.business.name, palette) });
  files.push(...fonts.files);
  files.push(...images.files);
  if (catalogueOn) {
    const exported = priceMode === 'on-request' ? items.map(({ price: _p, mrp: _m, ...rest }) => rest) : items;
    files.push({ path: 'catalogue.csv', content: '﻿' + catalogueToCsv(exported, industry?.catalogue.attributes ?? []) });
  }
  files.push({ path: '_headers', content: headersFile() });
  files.push({ path: 'netlify.toml', content: netlifyToml() });
  if (mode === 'production') {
    const pages = ['index.html', ...(catalogueOn ? ['catalogue.html'] : []), 'privacy.html'];
    files.push({ path: 'sitemap.xml', content: sitemap(siteUrl, pages, now) });
    const robots = s.demo ? 'User-agent: *\nDisallow:\n' : `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`;
    files.push({ path: 'robots.txt', content: robots });
  }
  files.push({ path: 'README.txt', content: readme(ctx, files) });
  return { files, warnings };
}

export async function generateSite(spec: ClientSiteSpec, opts: GenerateOptions = {}): Promise<GeneratedFile[]> {
  return (await generateSiteWithReport(spec, opts)).files;
}
