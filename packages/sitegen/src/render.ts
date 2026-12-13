// Page rendering. Every spec string goes through the auto-escaping `html` template; URLs go
// through safeHttpUrl or are built from digits only. No inline scripts (except JSON-LD), no
// style attributes and no event handler attributes anywhere.
import type { CatalogueItem, ClientSiteSpec, Industry, PriceMode } from '@aa/core';
import { basketMessage, business as aa, formatINR, safeHttpUrl, safeJsonLd, slugify } from '@aa/core';
import { html, join, raw, toString, type SafeHtml } from './html.ts';
import { icon } from './icons.ts';
import { encodePath } from './paths.ts';
import { fill, placeholderFor, type Preset } from './presets.ts';
import { gemFor, isJewelleryKind, metalFor, placeholderPath, type PlaceholderKind, type PlaceholderRequest } from './svg.ts';
import type { Palette } from './theme.ts';

export interface Ctx {
  spec: ClientSiteSpec;
  industry: Industry | undefined;
  preset: Preset;
  palette: Palette;
  mode: 'production' | 'preview';
  noindex: boolean;
  demo: boolean;
  /** Final URL with trailing slash, or ''. */
  siteUrl: string;
  now: Date;
  itemLabel: string;
  priceMode: PriceMode;
  /** WhatsApp digits or ''. */
  wa: string;
  /** "+digits" or ''. */
  tel: string;
  catalogueOn: boolean;
  basketOn: boolean;
  /** Client images that were copied and can be shown. */
  images: Set<string>;
  placeholders: Map<string, PlaceholderRequest>;
  groups: Group[];
  heroKind: PlaceholderKind;
  cssHref: string;
  jsHref: string;
  fontPreload: string[];
  warn: (message: string) => void;
}

export interface Group {
  name: string;
  slug: string;
  items: ItemView[];
}

export interface ItemView {
  item: CatalogueItem;
  index: number;
  catSlug: string;
  img: { src: string; alt: string; width: number; height: number; photo: boolean };
  /** Price shown to visitors (undefined when hidden by priceMode or absent). */
  visiblePrice: number | undefined;
  waHref: string;
}

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'";
export const CSP_HEADER = `${CSP}; frame-ancestors 'none'; upgrade-insecure-requests`;

// ---------------------------------------------------------------- helpers

function demoPrefix(ctx: Ctx): string {
  return ctx.demo ? `[Demo] I saw your ${ctx.industry?.singular ?? 'website'} demo and want a site like this.` : '';
}

/** wa.me link (digits only) with the demo prefix applied on demo sites. */
export function waHref(ctx: Ctx, message: string): string {
  if (!ctx.wa) return '';
  const prefix = demoPrefix(ctx);
  const text = prefix ? `${prefix}\n\n${message}` : message;
  return `https://wa.me/${ctx.wa}?text=${encodeURIComponent(text)}`;
}

function greetingHref(ctx: Ctx): string {
  return waHref(ctx, fill(ctx.preset.waGreeting, { name: ctx.spec.business.name }));
}

function mapsHref(ctx: Ctx): string {
  const b = ctx.spec.business;
  const safe = safeHttpUrl(b.mapsUrl);
  if (safe) return safe;
  const q = [b.address, b.city].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

function phoneText(ctx: Ctx): string {
  return ctx.spec.business.phoneDisplay || ctx.spec.business.phoneE164 || '';
}

function paragraphs(text: string | undefined): SafeHtml {
  if (!text) return raw('');
  return join(text.split(/\n\s*\n/).map((p) => html`<p>${p.replace(/\s*\n\s*/g, ' ')}</p>`));
}

function capitalise(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function plural(ctx: Ctx, n: number): string {
  return `${n} ${n === 1 ? ctx.itemLabel : `${ctx.itemLabel}s`}`;
}

function attrKeys(ctx: Ctx, items: CatalogueItem[]): string[] {
  const keys = [...(ctx.industry?.catalogue.attributes ?? [])];
  for (const it of items) for (const k of Object.keys(it.attrs ?? {})) if (!keys.includes(k)) keys.push(k);
  return keys.filter((k) => items.some((it) => it.attrs?.[k]));
}

function metaLine(ctx: Ctx, item: CatalogueItem): string {
  const keys = attrKeys(ctx, [item]);
  return keys.map((k) => item.attrs?.[k] ?? '').filter(Boolean).slice(0, 3).join(' · ');
}

function priceHtml(ctx: Ctx, v: ItemView, cls = 'price'): SafeHtml {
  const { item } = v;
  if (ctx.priceMode === 'on-request' || (ctx.priceMode === 'shown' && item.price === undefined)) {
    return html`<p class="${cls} price-ask">Price on request</p>`;
  }
  if (v.visiblePrice === undefined) return raw('');
  const mrp = item.mrp !== undefined && item.mrp > v.visiblePrice ? item.mrp : undefined;
  const off = mrp ? Math.round(((mrp - v.visiblePrice) / mrp) * 100) : 0;
  return html`<p class="${cls}"><span>${formatINR(v.visiblePrice)}</span>${mrp ? html`<s><span class="sr-only">MRP </span>${formatINR(mrp)}</s>${off >= 1 ? html`<span class="save">${off}% off</span>` : ''}` : ''}</p>`;
}

// ---------------------------------------------------------------- catalogue model

export function buildGroups(ctx: Omit<Ctx, 'groups'>, items: CatalogueItem[]): Group[] {
  const order: string[] = [];
  const listed = ctx.spec.catalogue?.categories ?? [];
  for (const c of listed) if (items.some((i) => i.category.toLowerCase() === c.toLowerCase())) order.push(c);
  for (const i of items) if (!order.some((c) => c.toLowerCase() === i.category.toLowerCase())) order.push(i.category);
  const used = new Set<string>();
  const perCatIndex = new Map<string, number>();
  let index = 0;
  return order.map((name) => {
    let slug = slugify(name) || 'other';
    while (used.has(slug)) slug += '-x';
    used.add(slug);
    const groupItems = items.filter((i) => i.category.toLowerCase() === name.toLowerCase());
    return {
      name,
      slug,
      items: groupItems.map((item) => {
        const n = perCatIndex.get(slug) ?? 0;
        perCatIndex.set(slug, n + 1);
        const photo = !!item.image && ctx.images.has(item.image);
        let img: ItemView['img'];
        if (photo && item.image) {
          img = { src: encodePath(item.image), alt: item.imageAlt || item.name, width: 800, height: 800, photo: true };
        } else {
          const kind = placeholderFor(ctx.preset, item.category, item.name);
          const req: PlaceholderRequest = isJewelleryKind(kind)
            ? { kind, metal: metalFor(item.attrs), gem: gemFor(item.attrs) }
            : { kind, variant: n % 2 };
          const path = placeholderPath(req);
          ctx.placeholders.set(path, req);
          img = { src: path, alt: '', width: 400, height: 400, photo: false };
        }
        const visiblePrice = ctx.priceMode === 'on-request' ? undefined : item.price;
        const href = waHref(ctx as Ctx, fill(ctx.preset.waItem, { name: ctx.spec.business.name, item: item.name, code: item.code }));
        return { item, index: index++, catSlug: slug, img, visiblePrice, waHref: href };
      })
    };
  });
}

// ---------------------------------------------------------------- shell

interface PageOpts {
  file: string;
  title: string;
  description: string;
  body: SafeHtml;
  current: 'home' | 'catalogue' | 'privacy' | '404';
  mbar: SafeHtml;
  dialogs?: SafeHtml;
  jsonLd?: unknown;
  /** Home page only: seo.keywords as a meta keywords tag. */
  keywords?: string[];
  /** '' for relative links; '/' style prefix for 404 pages on production hosts. */
  root?: string;
}

function navItems(ctx: Ctx, current: PageOpts['current'], root: string): Array<{ href: string; label: string; current: boolean }> {
  const s = ctx.spec;
  const home = current === 'home' ? '' : `${root}index.html`;
  const items: Array<{ href: string; label: string; current: boolean }> = [];
  if (s.business.about) items.push({ href: `${home}#about`, label: 'About', current: false });
  if (s.sections?.services?.length) items.push({ href: `${home}#services`, label: ctx.preset.appointment ? 'Care' : 'Services', current: false });
  if (ctx.catalogueOn) items.push({ href: `${root}catalogue.html`, label: ctx.preset.catalogueNav, current: current === 'catalogue' });
  if (s.sections?.team?.length) items.push({ href: `${home}#team`, label: ctx.preset.teamTitle.replace(/^Our /, '').replace(/^./, (c) => c.toUpperCase()), current: false });
  items.push({ href: `${home}#visit`, label: 'Visit', current: false });
  return items;
}

function head(ctx: Ctx, o: PageOpts, root: string): SafeHtml {
  const s = ctx.spec;
  const canonical = ctx.siteUrl && ctx.mode === 'production' && o.current !== '404' ? ctx.siteUrl + (o.file === 'index.html' ? '' : o.file) : '';
  const ogImage = ctx.siteUrl ? firstPhotoUrl(ctx) : '';
  const metaCsp = ctx.mode === 'production' || ctx.demo;
  return html`<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${metaCsp ? html`<meta http-equiv="Content-Security-Policy" content="${CSP}">\n` : ''}<title>${o.title}</title>
<meta name="description" content="${o.description}">
${o.keywords?.length ? html`<meta name="keywords" content="${o.keywords.join(', ')}">
` : ''}${ctx.noindex || o.current === '404' ? html`<meta name="robots" content="noindex, nofollow">\n` : ''}<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="${ctx.palette.style === 'classic' ? ctx.palette.deep : ctx.palette.paper}">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
${canonical ? html`<link rel="canonical" href="${canonical}">\n` : ''}${ctx.fontPreload.map((f) => html`<link rel="preload" href="${root}${f}" as="font" type="font/woff2" crossorigin>\n`)}<link rel="stylesheet" href="${root}${ctx.cssHref}">
<script src="${root}${ctx.jsHref}" defer></script>
<meta property="og:type" content="website">
<meta property="og:site_name" content="${s.business.name}">
<meta property="og:title" content="${o.title}">
<meta property="og:description" content="${o.description}">
<meta property="og:locale" content="en_IN">
${ctx.siteUrl ? html`<meta property="og:url" content="${ctx.siteUrl + (o.file === 'index.html' ? '' : o.file)}">\n` : ''}${ogImage ? html`<meta property="og:image" content="${ogImage}">\n` : ''}<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">
${o.jsonLd ? html`<script type="application/ld+json">${raw(safeJsonLd(o.jsonLd))}</script>\n` : ''}`;
}

function firstPhotoUrl(ctx: Ctx): string {
  const candidates = [
    ...(ctx.spec.sections?.gallery ?? []).map((g) => g.image),
    ...(ctx.spec.catalogue?.items ?? []).map((i) => i.image ?? '')
  ].filter((p) => p && ctx.images.has(p) && /\.(jpe?g|png|webp)$/i.test(p));
  return candidates[0] ? ctx.siteUrl + encodePath(candidates[0]) : '';
}

/** Encoded path of the client's logo when it was copied into the site, or ''. */
function logoSrc(ctx: Ctx): string {
  const logo = ctx.spec.business.logo;
  return logo && ctx.images.has(logo) ? encodePath(logo) : '';
}

function demoBanner(ctx: Ctx): SafeHtml {
  if (!ctx.demo) return raw('');
  const singular = ctx.industry?.singular ?? 'business';
  const href = `https://wa.me/${aa.contact.whatsapp.replace(/\D+/g, '')}?text=${encodeURIComponent(`Hi ${aa.brand.name}, I saw your ${singular} demo and want a site like this.`)}`;
  return html`<aside class="demo-banner" aria-label="Demo notice"><div class="wrap"><p>Demo website for a fictional business, built by ${aa.brand.name}.</p><a href="${href}" target="_blank" rel="noopener">${icon('wa')}Want one like this?</a></div></aside>`;
}

function header(ctx: Ctx, o: PageOpts, root: string): SafeHtml {
  const s = ctx.spec;
  const items = navItems(ctx, o.current, root);
  const link = (i: { href: string; label: string; current: boolean }) =>
    html`<li><a href="${i.href}"${i.current ? raw(' aria-current="page"') : ''}>${i.label}</a></li>`;
  const greet = greetingHref(ctx);
  const ctaLabel = ctx.preset.appointment ? 'Request appointment' : 'WhatsApp us';
  const basketBtn = o.current === 'catalogue' && ctx.basketOn
    ? html`<button type="button" class="btn btn-outline header-basket" data-open-basket data-basket-label="${ctx.preset.basketName}" hidden>${icon('bag')}${ctx.preset.basketName} <span class="count" data-basket-count>0</span></button>`
    : '';
  return html`<header class="site-header">
<div class="wrap header-row">
<a class="brand" href="${root}index.html">${logoSrc(ctx) ? html`<img class="brand-logo" src="${root}${logoSrc(ctx)}" alt="" height="36">` : html`<img src="${root}favicon.svg" alt="" width="36" height="36">`}<span class="brand-name">${s.business.name}</span></a>
<nav class="nav-main" aria-label="Main"><ul>${items.map(link)}</ul></nav>
${basketBtn}${greet ? html`<a class="btn btn-primary header-cta" href="${greet}" target="_blank" rel="noopener">${icon('wa')}${ctaLabel}</a>` : ''}
<details class="menu"><summary>${icon('menu')}Menu</summary><nav class="menu-panel" aria-label="Menu"><ul>${items.map(link)}<li><a href="${root}privacy.html"${o.current === 'privacy' ? raw(' aria-current="page"') : ''}>Privacy</a></li></ul></nav></details>
</div>
</header>`;
}

function footer(ctx: Ctx, root: string): SafeHtml {
  const s = ctx.spec;
  const b = s.business;
  const year = ctx.now.getFullYear();
  const map = mapsHref(ctx);
  const greet = greetingHref(ctx);
  return html`<footer class="site-footer on-deep">
<div class="wrap">
<div class="footer-grid">
<div>
<p class="footer-brand">${b.name}</p>
${b.tagline ? html`<p>${b.tagline}</p>` : ''}
${b.address || b.city ? html`<p>${[b.address, b.city].filter(Boolean).join(', ')}</p>` : ''}
${ctx.demo ? html`<p>Demo website: this business, its people and its ${ctx.itemLabel}s are fictional.</p>` : ''}
</div>
<nav aria-label="Footer"><h2>Explore</h2><ul class="footer-links">
<li><a href="${root}index.html">Home</a></li>
${ctx.catalogueOn ? html`<li><a href="${root}catalogue.html">${ctx.preset.catalogueTitle}</a></li>` : ''}
<li><a href="${root}index.html#visit">${ctx.preset.contactTitle}</a></li>
<li><a href="${root}privacy.html">Privacy notice</a></li>
</ul></nav>
<div><h2>Contact</h2><ul class="footer-links">
${ctx.tel ? html`<li><a href="tel:${ctx.tel}">${icon('phone')}&nbsp;${phoneText(ctx)}</a></li>` : ''}
${greet ? html`<li><a href="${greet}" target="_blank" rel="noopener">${icon('wa')}&nbsp;WhatsApp</a></li>` : ''}
${b.email ? html`<li><a href="mailto:${b.email}">${icon('mail')}&nbsp;${b.email}</a></li>` : ''}
${map ? html`<li><a href="${map}" target="_blank" rel="noopener">${icon('pin')}&nbsp;Directions</a></li>` : ''}
</ul></div>
</div>
<div class="footer-base"><p>© ${year} ${b.name}</p><p class="credit">Website by <a href="${aa.site.url}" rel="noopener">${aa.brand.name}</a></p></div>
</div>
</footer>`;
}

export function renderPage(ctx: Ctx, o: PageOpts): string {
  const root = o.root ?? '';
  const hasBar = toString(o.mbar).trim() !== '';
  return `<!DOCTYPE html>
<html lang="en-IN" class="style-${ctx.palette.style}">
<head>
${toString(head(ctx, o, root))}</head>
<body${hasBar ? ' class="has-mbar"' : ''}>
<a class="skip" href="#main">Skip to content</a>
${toString(demoBanner(ctx))}
${toString(header(ctx, o, root))}
<main id="main">
${toString(o.body)}
</main>
${toString(footer(ctx, root))}
${toString(o.mbar)}
${o.dialogs ? toString(o.dialogs) : ''}
<p class="sr-only" aria-live="polite" data-live></p>
</body>
</html>
`;
}

function mobileBar(ctx: Ctx, page: PageOpts['current'], root = ''): SafeHtml {
  const greet = greetingHref(ctx);
  const parts: SafeHtml[] = [];
  const waLabel = ctx.preset.appointment ? 'Appointment' : 'WhatsApp';
  if (page === 'catalogue' && ctx.basketOn) {
    if (ctx.tel) parts.push(html`<a class="btn btn-outline no-basket" href="tel:${ctx.tel}">${icon('phone')}Call</a>`);
    if (greet) parts.push(html`<a class="btn btn-outline" href="${greet}" target="_blank" rel="noopener">${icon('wa')}${waLabel}</a>`);
    parts.push(html`<button type="button" class="btn btn-primary" data-open-basket data-basket-label="${ctx.preset.basketName}" hidden>${ctx.preset.basketName} <span class="count" data-basket-count>0</span></button>`);
  } else {
    if (ctx.tel) parts.push(html`<a class="btn btn-outline" href="tel:${ctx.tel}">${icon('phone')}Call</a>`);
    if (page === 'home' && ctx.catalogueOn && !greet) parts.push(html`<a class="btn btn-outline" href="${root}catalogue.html">${ctx.preset.catalogueNav}</a>`);
    if (greet) parts.push(html`<a class="btn btn-primary" href="${greet}" target="_blank" rel="noopener">${icon('wa')}${waLabel}</a>`);
  }
  if (!parts.length) return raw('');
  return html`<aside class="mbar" aria-label="Quick actions">${parts}</aside>`;
}

// ---------------------------------------------------------------- JSON-LD

export function jsonLd(ctx: Ctx): Record<string, unknown> {
  const s = ctx.spec;
  const b = s.business;
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': ctx.preset.schemaType, name: b.name };
  const description = s.seo?.description || b.tagline;
  if (description) data.description = description;
  if (ctx.siteUrl) {
    data.url = ctx.siteUrl;
    const photo = firstPhotoUrl(ctx);
    if (photo) data.image = photo;
    const logo = logoSrc(ctx);
    if (logo) data.logo = ctx.siteUrl + logo;
  }
  if (s.seo?.keywords?.length) data.keywords = s.seo.keywords.join(', ');
  if (b.phoneE164) data.telephone = b.phoneE164;
  if (b.email) data.email = b.email;
  if (b.address || b.city) {
    const address: Record<string, string> = { '@type': 'PostalAddress' };
    if (b.address) address.streetAddress = b.address;
    if (b.city) address.addressLocality = b.city;
    data.address = address;
  }
  const map = safeHttpUrl(b.mapsUrl);
  if (map) data.hasMap = map;
  return data;
}

// ---------------------------------------------------------------- home page

function cardLink(ctx: Ctx, v: ItemView, eager: boolean): SafeHtml {
  const it = v.item;
  const meta = metaLine(ctx, it);
  return html`<li><a class="card" href="catalogue.html#item-${it.code}">
<div class="card-media"><img src="${v.img.src}" alt="${v.img.alt}" width="${v.img.width}" height="${v.img.height}"${eager ? '' : raw(' loading="lazy"')} decoding="async">${it.badge ? html`<p class="badge">${it.badge}</p>` : ''}</div>
<div class="card-body"><h3 class="card-title">${it.name}</h3><p class="code">Code ${it.code}</p>${meta ? html`<p class="meta">${meta}</p>` : ''}${priceHtml(ctx, v)}</div>
</a></li>`;
}

export function homePage(ctx: Ctx): string {
  const s = ctx.spec;
  const b = s.business;
  const p = ctx.preset;
  const greet = greetingHref(ctx);
  const map = mapsHref(ctx);
  const items = ctx.groups.flatMap((g) => g.items);
  const listLayout = !p.basket && p.appointment;

  // Hero
  const eyebrow = [b.name, b.city].filter(Boolean).join(' · ');
  const lead = s.seo?.description;
  const cta: SafeHtml[] = [];
  if (p.appointment && greet) {
    cta.push(html`<a class="btn btn-primary" href="${greet}" target="_blank" rel="noopener">${icon('calendar')}${p.heroCta}</a>`);
    if (ctx.catalogueOn) cta.push(html`<a class="btn btn-outline" href="catalogue.html">${p.catalogueTitle}</a>`);
  } else {
    if (ctx.catalogueOn) cta.push(html`<a class="btn btn-primary" href="catalogue.html">${p.heroCta}${icon('arrow')}</a>`);
    if (greet) cta.push(html`<a class="btn ${ctx.catalogueOn ? 'btn-outline' : 'btn-primary'}" href="${greet}" target="_blank" rel="noopener">${icon('wa')}Chat on WhatsApp</a>`);
    else if (ctx.tel) cta.push(html`<a class="btn btn-outline" href="tel:${ctx.tel}">${icon('phone')}Call ${phoneText(ctx)}</a>`);
  }
  const heroPhoto = (s.sections?.gallery ?? []).find((g) => ctx.images.has(g.image));
  const heroArt = heroPhoto
    ? html`<img class="photo" src="${encodePath(heroPhoto.image)}" alt="${heroPhoto.alt}" width="800" height="1000">`
    : html`<img src="assets/hero.svg" alt="" width="560" height="500">`;
  const hero = html`<section class="hero${ctx.palette.style === 'classic' ? ' on-deep' : ''}" aria-labelledby="hero-title">
<div class="wrap"><div class="hero-grid">
<div class="hero-copy">
${eyebrow ? html`<p class="eyebrow">${eyebrow}</p>` : ''}
<h1 id="hero-title">${b.tagline || b.name}</h1>
${lead ? html`<p class="lead">${lead}</p>` : ''}
${cta.length ? html`<div class="hero-actions">${cta}</div>` : ''}
${b.trustPoints?.length ? html`<ul class="trust" aria-label="Why choose us">${b.trustPoints.map((t) => html`<li>${t}</li>`)}</ul>` : ''}
</div>
<div class="hero-art">${heroArt}</div>
</div></div>
</section>`;

  // Quick facts
  const quick: SafeHtml[] = [];
  const firstHours = b.hours?.[0];
  if (firstHours) quick.push(html`<li>${icon('clock')}<div><strong>${b.hours && b.hours.length > 1 ? 'Timings' : firstHours.days}</strong>${b.hours && b.hours.length > 1 ? html`<a href="#visit">${firstHours.days}: ${firstHours.time}</a>` : html`<span>${firstHours.time}</span>`}</div></li>`);
  if (ctx.tel) quick.push(html`<li>${icon('phone')}<div><strong>Call</strong><a href="tel:${ctx.tel}">${phoneText(ctx)}</a></div></li>`);
  if (b.address || b.city) {
    const place = b.address || b.city;
    quick.push(html`<li>${icon('pin')}<div><strong>Visit</strong>${map ? html`<a href="${map}" target="_blank" rel="noopener">${place}</a>` : html`<span>${place}</span>`}</div></li>`);
  }
  const quickHtml = quick.length
    ? html`<section class="quick" aria-label="Quick facts"><div class="wrap"><ul class="quick-${quick.length}">${quick}</ul></div></section>`
    : '';

  const about = b.about
    ? html`<section class="section" id="about" aria-labelledby="about-title"><div class="wrap split">
<div class="section-head"><p class="eyebrow">About us</p><h2 id="about-title">${b.name}</h2></div>
<div class="prose-lg">${paragraphs(b.about)}</div>
</div></section>`
    : '';

  const services = s.sections?.services?.length
    ? html`<section class="section section-alt" id="services" aria-labelledby="services-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">${p.appointment ? 'Care' : 'Services'}</p><h2 id="services-title">${p.servicesTitle}</h2></div>
<ul class="${s.sections.services.length === 4 ? 'cards n4' : 'cards'}">${s.sections.services.map((sv, i) => html`<li class="svc"><span class="num">${String(i + 1).padStart(2, '0')}</span><h3>${sv.title}</h3>${sv.description ? html`<p>${sv.description}</p>` : ''}</li>`)}</ul>
</div></section>`
    : '';

  let highlights: SafeHtml | string = '';
  if (ctx.catalogueOn) {
    const featured = [...items].sort((a, c) => (a.item.badge ? 0 : 1) - (c.item.badge ? 0 : 1) || a.index - c.index).slice(0, listLayout ? 6 : 8);
    const cats = ctx.groups.length;
    highlights = html`<section class="section" id="highlights" aria-labelledby="highlights-title"><div class="wrap">
<div class="section-head center"><p class="eyebrow">${p.catalogueNav}</p><h2 id="highlights-title">${p.highlightsTitle}</h2><p>${plural(ctx, items.length)}${cats > 1 ? ` across ${cats} categories` : ''}. ${p.basket && ctx.basketOn ? `Add the ones you like to your ${p.basketName.toLowerCase()} and send it on WhatsApp.` : 'Tap any one for details.'}</p></div>
<ul class="items${listLayout ? ' list' : ''}">${featured.map((v, i) => cardLink(ctx, v, i < 2))}</ul>
<div class="section-foot"><a class="btn btn-primary" href="catalogue.html">See all ${plural(ctx, items.length)}${icon('arrow')}</a></div>
</div></section>`;
  }

  const appointment = p.appointment && greet
    ? html`<section class="section section-alt" id="appointment" aria-labelledby="appointment-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">Appointments</p><h2 id="appointment-title">Request an appointment on WhatsApp</h2><p>No forms and no account. We confirm a time by message.</p></div>
<ol class="steps">
<li><strong>Tap the button</strong><p>WhatsApp opens with a short message ready to send.</p></li>
<li><strong>Add your name and a preferred time</strong><p>That is all we need to find you a slot.</p></li>
<li><strong>We confirm your slot</strong><p>We reply during clinic hours with a time.</p></li>
</ol>
<div class="notice" role="note">${icon('info')}<div><p><strong>Please do not send symptoms, reports or other medical details on WhatsApp.</strong> Share them with the doctor at your visit.</p><p>In an emergency, call 112 or go to the nearest hospital. WhatsApp messages are not monitored round the clock.</p></div></div>
<div class="section-foot"><a class="btn btn-primary" href="${greet}" target="_blank" rel="noopener">${icon('wa')}Request an appointment</a></div>
</div></section>`
    : '';

  const team = s.sections?.team?.length
    ? html`<section class="section" id="team" aria-labelledby="team-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">${p.teamTitle}</p><h2 id="team-title">${p.appointment ? 'Meet the doctors' : 'Meet the team'}</h2></div>
<ul class="team">${s.sections.team.map((m) => {
        const photo = m.image && ctx.images.has(m.image);
        const initials = m.name.replace(/^(dr\.?|mr\.?|ms\.?|mrs\.?)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0] ?? '').join('').toUpperCase();
        return html`<li class="person"><div class="avatar">${photo && m.image ? html`<img src="${encodePath(m.image)}" alt="" width="136" height="136" loading="lazy">` : html`<span aria-hidden="true">${initials}</span>`}</div><div><h3>${m.name}</h3>${m.role ? html`<p class="role">${m.role}</p>` : ''}${m.bio ? html`<p class="bio">${m.bio}</p>` : ''}</div></li>`;
      })}</ul>
</div></section>`
    : '';

  const galleryItems = (s.sections?.gallery ?? []).filter((g) => ctx.images.has(g.image) && g !== heroPhoto);
  const gallery = galleryItems.length
    ? html`<section class="section section-alt" id="gallery" aria-labelledby="gallery-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">${p.galleryTitle}</p><h2 id="gallery-title">A look inside</h2></div>
<ul class="gallery">${galleryItems.map((g) => html`<li><img src="${encodePath(g.image)}" alt="${g.alt}" width="800" height="600" loading="lazy" decoding="async"></li>`)}</ul>
</div></section>`
    : '';

  const testimonials = s.sections?.testimonials?.length
    ? html`<section class="section" id="reviews" aria-labelledby="reviews-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">Reviews</p><h2 id="reviews-title">What customers say</h2></div>
<ul class="quotes">${s.sections.testimonials.map((t) => html`<li><figure class="quote"><blockquote><p>${t.quote}</p></blockquote><figcaption>${t.author}${t.source ? ` · ${t.source}` : ''}</figcaption></figure></li>`)}</ul>
</div></section>`
    : '';

  const faq = s.sections?.faq?.length
    ? html`<section class="section${galleryItems.length ? '' : ' section-alt'}" id="faq" aria-labelledby="faq-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">FAQ</p><h2 id="faq-title">Questions, answered</h2></div>
<div class="faq">${s.sections.faq.map((f) => html`<details><summary>${f.q}</summary><div class="answer">${paragraphs(f.a)}</div></details>`)}</div>
</div></section>`
    : '';

  const hoursPanel = b.hours?.length
    ? html`<div class="panel"><h3>${p.appointment ? 'Clinic timings' : 'Opening hours'}</h3><table class="hours"><tbody>${b.hours.map((h) => html`<tr><th scope="row">${h.days}</th><td>${h.time}</td></tr>`)}</tbody></table></div>`
    : '';
  const contactRows: SafeHtml[] = [];
  if (b.address || b.city) contactRows.push(html`<li>${icon('pin')}<div>${[b.address, b.city].filter(Boolean).join(', ')}${map ? html`<br><a href="${map}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</div></li>`);
  if (ctx.tel) contactRows.push(html`<li>${icon('phone')}<div><span>Phone</span><a href="tel:${ctx.tel}">${phoneText(ctx)}</a></div></li>`);
  if (greet) contactRows.push(html`<li>${icon('wa')}<div><span>WhatsApp</span><a href="${greet}" target="_blank" rel="noopener">${p.appointment ? 'Request an appointment' : 'Send us a message'}</a></div></li>`);
  if (b.email) contactRows.push(html`<li>${icon('mail')}<div><span>Email</span><a href="mailto:${b.email}">${b.email}</a></div></li>`);
  const visit = hoursPanel || contactRows.length
    ? html`<section class="section${faq && !galleryItems.length ? '' : ' section-alt'}" id="visit" aria-labelledby="visit-title"><div class="wrap">
<div class="section-head"><p class="eyebrow">Visit</p><h2 id="visit-title">${p.contactTitle}</h2></div>
<div class="visit">${hoursPanel}${contactRows.length ? html`<div class="panel"><h3>Contact</h3><ul class="contact-list">${contactRows}</ul></div>` : ''}</div>
</div></section>`
    : html`<span id="visit"></span>`;

  const industryName = ctx.industry ? capitalise(ctx.industry.singular) : '';
  const title = s.seo?.title || (b.city && industryName ? `${b.name} · ${industryName} in ${b.city}` : b.tagline ? `${b.name} · ${b.tagline}` : b.name);
  const description = (s.seo?.description || [b.tagline, b.about?.split(/\n/)[0]].filter(Boolean).join('. ')).slice(0, 300) || b.name;
  return renderPage(ctx, {
    file: 'index.html',
    title,
    description,
    current: 'home',
    jsonLd: jsonLd(ctx),
    keywords: s.seo?.keywords,
    body: html`${hero}${quickHtml}${about}${services}${highlights}${appointment}${team}${gallery}${testimonials}${faq}${visit}`,
    mbar: mobileBar(ctx, 'home')
  });
}

// ---------------------------------------------------------------- catalogue page

function itemCard(ctx: Ctx, v: ItemView, eager: boolean): SafeHtml {
  const it = v.item;
  const keys = attrKeys(ctx, [it]);
  const meta = metaLine(ctx, it);
  const search = [it.name, it.code, it.category, it.badge, it.description, ...Object.values(it.attrs ?? {})].filter(Boolean).join(' ');
  const attrs = it.attrs ?? {};
  return html`<li id="item-${it.code}" data-code="${it.code}" data-name="${it.name}" data-cat="${v.catSlug}"${v.visiblePrice !== undefined ? html` data-price="${v.visiblePrice}"` : ''} data-attrs="${JSON.stringify(attrs)}" data-search="${search}">
<article class="card" aria-labelledby="t-${it.code}">
<div class="card-media"><img src="${v.img.src}" alt="${v.img.alt}" width="${v.img.width}" height="${v.img.height}"${eager ? '' : raw(' loading="lazy"')} decoding="async">${it.badge ? html`<p class="badge">${it.badge}</p>` : ''}</div>
<div class="card-body">
<h3 class="card-title" id="t-${it.code}" data-title>${it.name}</h3>
<p class="code">Code ${it.code}</p>
${meta ? html`<p class="meta">${meta}</p>` : ''}${priceHtml(ctx, v)}${it.inStock === false ? html`<p class="stock-out">Out of stock</p>` : ''}
${it.description ? html`<p class="desc">${it.description}</p>` : ''}
${keys.length ? html`<dl data-full-attrs hidden>${keys.map((k) => html`<div><dt>${capitalise(k)}</dt><dd>${attrs[k] ?? ''}</dd></div>`)}</dl>` : ''}
${ctx.basketOn ? html`<p class="in-list" data-in-list hidden></p>` : ''}
${ctx.basketOn || v.waHref ? html`<div class="card-actions">${ctx.basketOn ? html`<button type="button" class="btn btn-primary btn-add" data-add="${it.code}" aria-label="${ctx.preset.addLabel}: ${it.name}" hidden>${icon('plus')}<span data-add-label="${ctx.preset.addLabel}">${ctx.preset.addLabel}</span></button>` : ''}${v.waHref ? html`<a class="btn btn-outline btn-wa" data-wa-item href="${v.waHref}" target="_blank" rel="noopener">${icon('wa')}<span class="wa-label">${ctx.spec.catalogue?.askLabel || (ctx.preset.appointment ? 'Request' : 'Enquire')}</span><span class="sr-only"> about ${it.name} on WhatsApp</span></a>` : ''}</div>` : ''}
</div>
</article>
</li>`;
}

function filterTools(ctx: Ctx, items: ItemView[]): SafeHtml {
  const all = items.map((v) => v.item);
  const selects: SafeHtml[] = [];
  for (const key of attrKeys(ctx, all)) {
    const withKey = all.filter((i) => i.attrs?.[key]);
    const values = [...new Set(withKey.map((i) => i.attrs?.[key] ?? ''))].filter(Boolean);
    if (values.length < 2 || values.length > 12 || values.length >= withKey.length) continue;
    values.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const id = `f-${slugify(key) || 'attr'}`;
    selects.push(html`<div class="field"><label for="${id}">${capitalise(key)}</label><select id="${id}" data-attr="${key}"><option value="">All</option>${values.map((v) => html`<option value="${v}">${v}</option>`)}</select></div>`);
    if (selects.length >= 4) break;
  }
  const hasPrices = items.some((v) => v.visiblePrice !== undefined);
  const sort = html`<div class="field"><label for="f-sort">Sort</label><select id="f-sort" data-sort><option value="featured">Featured</option><option value="name">Name A to Z</option>${hasPrices ? html`<option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option>` : ''}</select></div>`;
  return html`<div class="tools" data-tools hidden>
<div class="tools-row">
<div class="field field-search"><label for="f-search" class="sr-only">Search ${ctx.itemLabel}s</label><div class="search">${icon('search')}<input id="f-search" type="search" placeholder="Search ${ctx.itemLabel}s" autocomplete="off" enterkeyhint="search"></div></div>
<button type="button" class="btn btn-outline filters-btn" data-filters-toggle aria-expanded="false" aria-controls="filters-panel">${icon('filter')}Filters <span class="count" data-filter-count hidden>0</span></button>
</div>
<div class="filters-panel" id="filters-panel">${selects}${sort}</div>
</div>`;
}

export function cataloguePage(ctx: Ctx): string {
  const s = ctx.spec;
  const p = ctx.preset;
  const items = ctx.groups.flatMap((g) => g.items);
  const listLayout = !p.basket && p.appointment;
  const priceNote = ctx.priceMode === 'on-request'
    ? `Prices change with the day's metal rate, so we share them on WhatsApp. Every ${ctx.itemLabel} has a code: mention it when you ask.`
    : ctx.priceMode === 'shown'
      ? 'Prices and availability are confirmed on WhatsApp before you pay.'
      : '';
  const note = ctx.industry?.id === 'jewellers' || ctx.priceMode !== 'on-request' ? priceNote : `Prices on request. Every ${ctx.itemLabel} has a code: mention it when you ask.`;
  const chips = ctx.groups.length > 1
    ? html`<nav class="chips" data-chips aria-label="Categories"><ul>${ctx.groups.map((g) => html`<li><a href="#c-${g.slug}" data-value="${g.slug}">${g.name} <span class="n">${g.items.length}</span></a></li>`)}</ul></nav>`
    : '';
  let eager = 0;
  const groups = ctx.groups.map((g) => html`<section class="group" id="c-${g.slug}" data-group="${g.slug}" aria-labelledby="h-${g.slug}">
<h2 class="group-title" id="h-${g.slug}">${g.name} <span>${plural(ctx, g.items.length)}</span></h2>
<ul class="items${listLayout ? ' list' : ''}">${g.items.map((v) => itemCard(ctx, v, eager++ < 4))}</ul>
</section>`);

  const appointmentNote = p.appointment
    ? html`<div class="notice" role="note">${icon('info')}<div><p><strong>Please do not send symptoms, reports or other medical details on WhatsApp.</strong> Your name and a preferred time are enough to request an appointment.</p><p>In an emergency, call 112 or go to the nearest hospital.</p></div></div>`
    : '';

  const body = html`<section class="page-head"><div class="wrap">
<p class="eyebrow">${s.business.name}</p>
<h1>${p.catalogueTitle}</h1>
<p>${p.catalogueIntro}</p>
${note ? html`<p class="note">${note}</p>` : ''}
</div></section>
<div class="wrap cat-wrap" data-catalogue data-site="${s.slug}" data-item-label="${ctx.itemLabel}">
${appointmentNote}
${filterTools(ctx, items)}
${chips}
<div class="status" data-status hidden><p data-count aria-live="polite">${plural(ctx, items.length)}</p><button type="button" class="link-btn" data-clear hidden>Clear filters</button></div>
${groups}
<div class="empty" data-empty hidden><p>No ${ctx.itemLabel}s match your search.</p><button type="button" class="btn btn-outline" data-clear>Clear filters</button></div>
</div>`;

  const detail = html`<dialog id="item-dialog" class="detail" aria-labelledby="item-dialog-title">
<div class="sheet-inner">
<div class="sheet-head"><p class="code" data-detail-code></p><button type="button" class="icon-btn" data-close aria-label="Close">${icon('close')}</button></div>
<div class="sheet-body"><div class="detail-grid">
<img class="detail-img" data-detail-img src="${items[0]?.img.src ?? 'favicon.svg'}" alt="" width="400" height="400">
<div class="detail-info">
<h2 id="item-dialog-title" data-detail-title>${p.catalogueTitle}</h2>
<p class="price" data-detail-price></p>
<p data-detail-desc></p>
<dl class="attrs" data-detail-attrs></dl>
<div class="detail-actions">
${ctx.basketOn ? html`<button type="button" class="btn btn-primary btn-block" data-detail-add>${icon('plus')}<span data-add-label="${p.addLabel}">${p.addLabel}</span></button>` : ''}
<a class="btn btn-outline btn-block" data-detail-wa href="${greetingHref(ctx) || '#'}" target="_blank" rel="noopener">${icon('wa')}${s.catalogue?.askLabel || (p.appointment ? 'Request an appointment' : 'Enquire on WhatsApp')}</a>
</div>
</div>
</div></div>
</div>
</dialog>`;

  let basket: SafeHtml | string = '';
  if (ctx.basketOn) {
    const [headLine = '', , tailLine = ''] = basketMessage(s.business.name, [], ctx.itemLabel).split('\n');
    const showPrices = ctx.priceMode !== 'on-request' && items.some((v) => v.visiblePrice !== undefined);
    basket = html`<dialog id="basket" class="sheet" aria-labelledby="basket-title" data-wa="${ctx.wa}" data-head="${headLine}" data-tail="${tailLine}" data-prefix="${demoPrefix(ctx)}" data-prices="${showPrices ? 'true' : 'false'}">
<div class="sheet-inner">
<div class="sheet-head"><h2 id="basket-title">Your ${p.basketName.toLowerCase()}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('close')}</button></div>
<div class="sheet-body">
<p class="basket-empty" data-basket-empty>Your ${p.basketName.toLowerCase()} is empty. Tap “${p.addLabel}” on any ${ctx.itemLabel}.</p>
<ul class="lines" data-lines></ul>
</div>
<div class="sheet-foot">
<p class="total" data-total hidden><span>Estimated total</span><span data-total-value></span></p>
<p>${p.sendLabel.includes('order') ? 'We confirm availability, final price and delivery on WhatsApp.' : 'We reply on WhatsApp with availability and price.'} Nothing is bought or paid for on this website.</p>
<a class="btn btn-primary btn-block" data-send href="https://wa.me/${ctx.wa}" target="_blank" rel="noopener" hidden>${icon('wa')}${p.sendLabel}</a>
<button type="button" class="link-btn" data-basket-clear hidden>Clear list</button>
</div>
</div>
</dialog>`;
  }

  return renderPage(ctx, {
    file: 'catalogue.html',
    title: `${p.catalogueTitle} · ${s.business.name}`,
    description: `${p.catalogueTitle} from ${s.business.name}: ${plural(ctx, items.length)}${ctx.groups.length > 1 ? ` in ${ctx.groups.map((g) => g.name).slice(0, 6).join(', ')}` : ''}.`.slice(0, 300),
    current: 'catalogue',
    body,
    dialogs: html`${detail}${basket}`,
    mbar: mobileBar(ctx, 'catalogue')
  });
}

// ---------------------------------------------------------------- privacy page

function longDate(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

export function privacyPage(ctx: Ctx): string {
  const s = ctx.spec;
  const b = s.business;
  const fiduciary = s.privacy?.fiduciaryName || b.name;
  const email = s.privacy?.contactEmail || b.email;
  const officer = s.privacy?.grievanceOfficer;
  const greet = greetingHref(ctx);
  const contactLine = email
    ? html`email <a href="mailto:${email}">${email}</a>`
    : ctx.tel
      ? html`call <a href="tel:${ctx.tel}">${phoneText(ctx)}</a>`
      : html`use the contact details on our <a href="index.html#visit">home page</a>`;
  const body = html`<div class="wrap"><article class="prose">
<p class="eyebrow">${b.name}</p>
<h1>Privacy notice</h1>
<p class="updated">Last updated ${longDate(ctx.now)}</p>
${ctx.demo ? html`<div class="callout"><p><strong>This is a demo website for a fictional business.</strong> ${aa.brand.name} built it to show what a site like this can do; the business, people and ${ctx.itemLabel}s are invented. On this demo, the WhatsApp buttons open a chat with ${aa.brand.name}, not a real business, and ${aa.brand.name}'s own privacy notice applies to that chat: <a href="${aa.site.url}" rel="noopener">${aa.site.url.replace(/^https?:\/\//, '')}</a>.</p></div>` : ''}
<h2>Who is responsible</h2>
<p>${fiduciary} ("we") runs this website. Under India's Digital Personal Data Protection Act, 2023, we are the <strong>Data Fiduciary</strong> for any personal data handled through it. ${aa.brand.name} built this website and may host or maintain it for us. When it does, ${aa.brand.name} acts only on our instructions, as our <strong>Data Processor</strong>.</p>
<h2>What this website collects</h2>
<p>Nothing. This website has no forms and no accounts. It sets no cookies and uses no analytics, advertising or tracking tools. It loads no scripts or fonts from other companies.</p>
${ctx.basketOn ? html`<h2>Your ${ctx.preset.basketName.toLowerCase()}</h2>
<p>When you add ${ctx.itemLabel}s to your ${ctx.preset.basketName.toLowerCase()}, the list is saved only in your own browser (its "local storage") so it is still there when you come back. It is not sent to us or anyone else unless you tap "${ctx.preset.sendLabel}". You can empty it at any time with "Clear list" or by clearing this site's data in your browser.</p>` : ''}
<h2>WhatsApp, phone and email</h2>
<p>When you tap a WhatsApp button, WhatsApp opens with a message you can read and change before sending. If you send it, WhatsApp (a service of Meta) carries the message under its own terms and privacy policy, and we receive your WhatsApp name, number and message. If you call or email us, we receive your number or email address.</p>
<p>We use these details only to reply to you${ctx.preset.appointment ? ' and arrange your appointment' : ctx.basketOn ? ' about your enquiry or order' : ''}. We keep messages only as long as we need them for that, and we delete them if you ask.</p>
${ctx.preset.appointment ? html`<p><strong>Health information:</strong> please do not send symptoms, reports or other medical details on WhatsApp, by email or through this website. Share them with the doctor at your visit.</p>` : ''}
<h2>Maps</h2>
<p>The map and directions links open Google Maps, a separate service with its own privacy policy. Nothing is loaded from Google until you tap a link.</p>
<h2>Server logs</h2>
<p>Like every website, the company that hosts this site may automatically record technical details of each visit (such as IP address, browser type, the page requested and the time) to deliver the site and keep it secure. We do not use these logs to identify you or for marketing.</p>
<h2>Your rights</h2>
<p>You can ask us for a summary of the personal data we hold about you, ask us to correct, complete or erase it, nominate someone to act for you, and raise a complaint. To do any of these, ${contactLine}${greet && email ? html` or message us on <a href="${greet}" target="_blank" rel="noopener">WhatsApp</a>` : ''}.${officer ? html` Our grievance officer is ${officer}.` : ''} If you are not satisfied with our reply, you may complain to the Data Protection Board of India.</p>
<h2>Changes</h2>
<p>If we change how this website handles personal data, we will update this page and the date at the top.</p>
</article></div>`;
  return renderPage(ctx, {
    file: 'privacy.html',
    title: `Privacy notice · ${b.name}`,
    description: `How ${b.name}'s website handles personal data: no forms, no cookies, no tracking.`,
    current: 'privacy',
    body,
    mbar: mobileBar(ctx, 'privacy')
  });
}

export function notFoundPage(ctx: Ctx, root: string): string {
  const body = html`<div class="wrap center-page">
<p class="eyebrow">Error 404</p>
<h1>We could not find that page</h1>
<p>The link may be old or mistyped. These will take you somewhere useful:</p>
<div class="hero-actions"><a class="btn btn-primary" href="${root}index.html">Go to the home page</a>${ctx.catalogueOn ? html`<a class="btn btn-outline" href="${root}catalogue.html">${ctx.preset.catalogueTitle}</a>` : ''}</div>
</div>`;
  return renderPage(ctx, {
    file: '404.html',
    title: `Page not found · ${ctx.spec.business.name}`,
    description: `Page not found on ${ctx.spec.business.name}'s website.`,
    current: '404',
    body,
    mbar: mobileBar(ctx, '404', root),
    root
  });
}
