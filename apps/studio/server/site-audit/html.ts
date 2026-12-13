// Facts from a page's HTML, read with plain string scanning (no DOM, no scripts run). Only measured facts
// leave this file: counts, flags, lengths and short titles. Page content is never stored.

export interface Tag {
  name: string;
  attrs: Record<string, string>;
}

const ATTR_RE = /([^\s"'=<>/`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function parseAttrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(ATTR_RE)) {
    const key = (m[1] ?? '').toLowerCase();
    if (!key || key in out) continue;
    out[key] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', ndash: '–', mdash: '—', reg: '®', trade: '™', rsquo: '’', lsquo: '‘', hellip: '…' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return NAMED[code.toLowerCase()] ?? all;
  });
}

/** Removes comments and the bodies of script/style/template/noscript/svg (keeping JSON-LD apart first). */
function stripNonContent(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|template|noscript|svg|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (m, name: string) => (name.toLowerCase() === 'iframe' ? m.replace(/>[\s\S]*<\//, '></') : ' '));
}

export function tags(html: string, names: string[]): Tag[] {
  const want = new Set(names.map((n) => n.toLowerCase()));
  const out: Tag[] = [];
  for (const m of html.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*?)?\/?>/g)) {
    const name = (m[1] ?? '').toLowerCase();
    if (want.has(name)) out.push({ name, attrs: parseAttrs(m[2] ?? '') });
  }
  return out;
}

function innerTexts(html: string, name: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}\\s*>`, 'gi');
  for (const m of html.matchAll(re)) out.push(cleanText(m[1] ?? ''));
  return out;
}

export function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export interface HtmlFacts {
  title: string;
  metaDescription: string;
  h1Count: number;
  viewport: string;
  ogTitle: boolean;
  ogImage: boolean;
  jsonLdTypes: string[];
  jsonLdInvalid: number;
  iconLink: boolean;
  images: number;
  imagesWithAlt: number;
  whatsapp: boolean;
  tel: boolean;
  mailto: boolean;
  visiblePhone: boolean;
  visibleEmail: boolean;
  maps: boolean;
  noindex: boolean;
  copyrightYear: number | null;
  tables: number;
  legacyTech: string[];
  insecureResources: number;
  scripts: number;
  stylesheets: number;
  words: number;
}

const PHONE_TEXT = /(?:\+91[\s-]?)?(?:\(?0\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}|[6-9]\d{4}[\s-]?\d{5}|[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4})|\+\d{1,3}[\s-]?\d[\d\s-]{7,13}\d/;
const EMAIL_TEXT = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const MAPS_URL = /(?:google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\/|google\.com\/maps\/embed)/i;
const WA_URL = /^(?:https?:\/\/)?(?:wa\.me\/|api\.whatsapp\.com\/send|web\.whatsapp\.com\/send|chat\.whatsapp\.com\/)|^whatsapp:/i;

function jsonLd(html: string): { types: string[]; invalid: number } {
  const types = new Set<string>();
  let invalid = 0;
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const n of node.slice(0, 50)) visit(n, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    const t = obj['@type'];
    for (const v of Array.isArray(t) ? t : [t]) if (typeof v === 'string') types.add(v.replace(/^https?:\/\/schema\.org\//, ''));
    if (obj['@graph']) visit(obj['@graph'], depth + 1);
  };
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = parseAttrs(m[1] ?? '');
    if ((attrs.type ?? '').toLowerCase().trim() !== 'application/ld+json') continue;
    try {
      visit(JSON.parse(m[2] ?? ''), 0);
    } catch {
      invalid++;
    }
  }
  return { types: [...types].slice(0, 20), invalid };
}

/** Latest year in a copyright line ("© 2015-2024" counts as 2024). */
export function copyrightYear(text: string): number | null {
  let best: number | null = null;
  for (const m of text.matchAll(/(?:©|\(c\)|copyright)[^0-9]{0,24}((?:19|20)\d{2})(?:\s*(?:-|–|—|to)\s*((?:19|20)\d{2}))?/gi)) {
    for (const y of [m[1], m[2]]) {
      const n = Number(y);
      if (y && n >= 1995 && n <= 2100 && (best === null || n > best)) best = n;
    }
  }
  return best;
}

export function analyseHtml(html: string, pageUrl: string): HtmlFacts {
  const page = new URL(pageUrl);
  const ld = jsonLd(html);
  const body = stripNonContent(html);
  const head = tags(body, ['meta', 'link', 'img', 'a', 'iframe', 'script', 'frameset', 'frame', 'embed', 'object', 'source', 'table']);
  const meta = (key: string, value: string) => head.filter((t) => t.name === 'meta' && (t.attrs[key] ?? '').toLowerCase() === value);
  const content = (list: Tag[]) => (list[0]?.attrs.content ?? '').trim();
  const rels = (t: Tag) => (t.attrs.rel ?? '').toLowerCase().split(/\s+/);
  const links = head.filter((t) => t.name === 'a').map((t) => (t.attrs.href ?? '').trim());
  const imgs = head.filter((t) => t.name === 'img');
  const iframes = head.filter((t) => t.name === 'iframe').map((t) => t.attrs.src ?? '');
  const scriptsAll = tags(html.replace(/<!--[\s\S]*?-->/g, ' '), ['script']);
  const text = cleanText(body.replace(/<head\b[\s\S]*?<\/head\s*>/i, ' '));
  const robotsMeta = [...meta('name', 'robots'), ...meta('name', 'googlebot')].map((t) => (t.attrs.content ?? '').toLowerCase());
  const insecure =
    page.protocol === 'https:'
      ? head.filter((t) => {
          const src = (t.name === 'link' ? (rels(t).includes('stylesheet') ? t.attrs.href : '') : t.attrs.src) ?? '';
          return /^http:\/\//i.test(src.trim());
        }).length
      : 0;
  const legacy: string[] = [];
  if (head.some((t) => t.name === 'frameset' || t.name === 'frame')) legacy.push('frames');
  if (head.some((t) => (t.name === 'embed' || t.name === 'object') && /\.swf\b|shockwave|flash/i.test(`${t.attrs.src ?? ''} ${t.attrs.data ?? ''} ${t.attrs.type ?? ''}`))) legacy.push('Flash');
  return {
    title: innerTexts(html.replace(/<svg\b[\s\S]*?<\/svg\s*>/gi, ' '), 'title')[0]?.slice(0, 200) ?? '',
    metaDescription: content(meta('name', 'description')).slice(0, 400),
    h1Count: innerTexts(body, 'h1').length,
    viewport: content(meta('name', 'viewport')).slice(0, 200),
    ogTitle: meta('property', 'og:title').length > 0,
    ogImage: meta('property', 'og:image').length > 0 && !!content(meta('property', 'og:image')),
    jsonLdTypes: ld.types,
    jsonLdInvalid: ld.invalid,
    iconLink: head.some((t) => t.name === 'link' && rels(t).some((r) => r === 'icon' || r === 'apple-touch-icon')),
    images: imgs.length,
    imagesWithAlt: imgs.filter((t) => 'alt' in t.attrs).length,
    whatsapp: links.some((h) => WA_URL.test(h)),
    tel: links.some((h) => /^tel:/i.test(h)),
    mailto: links.some((h) => /^mailto:/i.test(h)),
    visiblePhone: PHONE_TEXT.test(text),
    visibleEmail: EMAIL_TEXT.test(text),
    maps: links.some((h) => MAPS_URL.test(h)) || iframes.some((s) => MAPS_URL.test(s)),
    noindex: robotsMeta.some((c) => /\bnoindex\b|\bnone\b/.test(c)),
    copyrightYear: copyrightYear(text),
    tables: head.filter((t) => t.name === 'table').length,
    legacyTech: legacy,
    insecureResources: insecure,
    scripts: scriptsAll.filter((t) => !!t.attrs.src).length,
    stylesheets: head.filter((t) => t.name === 'link' && rels(t).includes('stylesheet')).length,
    words: text ? text.split(/\s+/).length : 0
  };
}
