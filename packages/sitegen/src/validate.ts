// validateSpec: checks a ClientSiteSpec from Studio, a JSON file or a CSV import and returns a
// normalised copy (trimmed text, digits-only WhatsApp) or a list of clear, path-prefixed errors.
import type { CatalogueItem, ClientSiteSpec, PriceMode } from '@aa/core';
import { getIndustry, isHexColour, safeHttpUrl } from '@aa/core';
import { imagePathProblem } from './paths.ts';
import { STYLES } from './theme.ts';

export type ValidationResult = { ok: true; spec: ClientSiteSpec; warnings: string[] } | { ok: false; errors: string[] };

export const LIMITS = {
  name: 120,
  tagline: 160,
  about: 2000,
  shortText: 80,
  text: 400,
  longText: 1200,
  hours: 14,
  trustPoints: 8,
  services: 24,
  team: 12,
  gallery: 36,
  testimonials: 12,
  faq: 30,
  items: 1000,
  categories: 40,
  attrs: 12,
  code: 24
} as const;

export const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/;
const PRICE_MODES: PriceMode[] = ['shown', 'on-request', 'optional'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

class Checker {
  errors: string[] = [];
  warnings: string[] = [];

  /** Optional string: trimmed; '' becomes undefined. */
  str(v: unknown, path: string, max: number, required = false): string | undefined {
    if (v === undefined || v === null || v === '') {
      if (required) this.errors.push(`${path} is required`);
      return undefined;
    }
    if (typeof v !== 'string') {
      this.errors.push(`${path} must be text`);
      return undefined;
    }
    const s = v.replace(/\r\n?/g, '\n').trim();
    if (!s) {
      if (required) this.errors.push(`${path} is required`);
      return undefined;
    }
    if (s.length > max) this.errors.push(`${path} is too long (${s.length} characters, max ${max})`);
    return s;
  }

  arr(v: unknown, path: string, max: number): unknown[] {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      this.errors.push(`${path} must be a list`);
      return [];
    }
    if (v.length > max) this.errors.push(`${path} has ${v.length} entries (max ${max})`);
    return v.slice(0, max);
  }

  obj(v: unknown, path: string, required = false): Obj | undefined {
    if (v === undefined || v === null) {
      if (required) this.errors.push(`${path} is required`);
      return undefined;
    }
    if (!isObj(v)) {
      this.errors.push(`${path} must be an object`);
      return undefined;
    }
    return v;
  }

  bool(v: unknown, path: string): boolean | undefined {
    if (v === undefined || v === null) return undefined;
    if (typeof v !== 'boolean') {
      this.errors.push(`${path} must be true or false`);
      return undefined;
    }
    return v;
  }

  image(v: unknown, path: string): string | undefined {
    const s = this.str(v, path, 200);
    if (!s) return undefined;
    const problem = imagePathProblem(s);
    if (problem) {
      this.errors.push(`${path} "${s}" ${problem}`);
      return undefined;
    }
    return s;
  }

  email(v: unknown, path: string): string | undefined {
    const s = this.str(v, path, 254);
    if (s && !EMAIL.test(s)) this.errors.push(`${path} "${s}" is not a valid email address`);
    return s;
  }

  url(v: unknown, path: string, httpsOnly = false): string | undefined {
    const s = this.str(v, path, 500);
    if (!s) return undefined;
    const safe = safeHttpUrl(s);
    if (!safe) {
      this.errors.push(`${path} must be a full http(s) URL, e.g. https://example.com`);
      return undefined;
    }
    if (httpsOnly && !safe.startsWith('https://')) this.errors.push(`${path} must start with https://`);
    return safe;
  }

  money(v: unknown, path: string): number | undefined {
    if (v === undefined || v === null || v === '') return undefined;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9) {
      this.errors.push(`${path} must be a number of rupees between 0 and 1,000,000,000`);
      return undefined;
    }
    if (!Number.isInteger(v)) this.warnings.push(`${path} ${v} was rounded to whole rupees`);
    return Math.round(v);
  }
}

function validateItem(c: Checker, raw: unknown, path: string): CatalogueItem | undefined {
  const o = c.obj(raw, path, true);
  if (!o) return undefined;
  const code = c.str(o.code, `${path}.code`, LIMITS.code, true);
  if (code && !CODE_PATTERN.test(code)) {
    c.errors.push(`${path}.code "${code}" may only use letters, digits, - _ and . (e.g. RG-104)`);
  }
  const name = c.str(o.name, `${path}.name`, LIMITS.name, true);
  const category = c.str(o.category, `${path}.category`, 60, true);
  const item: CatalogueItem = { code: code ?? '', name: name ?? '', category: category ?? '' };
  const price = c.money(o.price, `${path}.price`);
  if (price !== undefined) item.price = price;
  const mrp = c.money(o.mrp, `${path}.mrp`);
  if (mrp !== undefined) {
    if (price === undefined || mrp <= price) c.warnings.push(`${path}.mrp is ignored: it must be higher than the price`);
    else item.mrp = mrp;
  }
  const image = c.image(o.image, `${path}.image`);
  if (image) item.image = image;
  const imageAlt = c.str(o.imageAlt, `${path}.imageAlt`, 200);
  if (imageAlt) item.imageAlt = imageAlt;
  const description = c.str(o.description, `${path}.description`, LIMITS.longText);
  if (description) item.description = description;
  const badge = c.str(o.badge, `${path}.badge`, 24);
  if (badge) item.badge = badge;
  const inStock = c.bool(o.inStock, `${path}.inStock`);
  if (inStock !== undefined) item.inStock = inStock;
  if (o.attrs !== undefined && o.attrs !== null) {
    const a = c.obj(o.attrs, `${path}.attrs`);
    if (a) {
      const keys = Object.keys(a);
      if (keys.length > LIMITS.attrs) c.errors.push(`${path}.attrs has ${keys.length} entries (max ${LIMITS.attrs})`);
      const attrs: Record<string, string> = {};
      for (const k of keys.slice(0, LIMITS.attrs)) {
        const key = k.trim();
        if (!key || key.length > 40) {
          c.errors.push(`${path}.attrs key "${k}" must be 1 to 40 characters`);
          continue;
        }
        const val = a[k];
        const s = c.str(typeof val === 'number' ? String(val) : val, `${path}.attrs.${key}`, LIMITS.shortText);
        if (s) attrs[key] = s;
      }
      if (Object.keys(attrs).length) item.attrs = attrs;
    }
  }
  return item;
}

export function validateSpec(input: unknown): ValidationResult {
  const c = new Checker();
  if (!isObj(input)) return { ok: false, errors: ['spec must be a JSON object'] };
  const o = input;

  if (o.version !== 1) c.errors.push('version must be 1');
  const slug = c.str(o.slug, 'slug', 60, true);
  if (slug && !SLUG_PATTERN.test(slug)) c.errors.push(`slug "${slug}" must use lowercase letters, digits and single hyphens (e.g. sharma-jewellers)`);
  const industry = c.str(o.industry, 'industry', 60, true);
  if (industry && !getIndustry(industry)) c.errors.push(`industry "${industry}" is not one of the industries in content/industries.json`);
  const demo = c.bool(o.demo, 'demo');

  // business
  const b = c.obj(o.business, 'business', true) ?? {};
  const business: ClientSiteSpec['business'] = { name: c.str(b.name, 'business.name', LIMITS.name, true) ?? '' };
  const tagline = c.str(b.tagline, 'business.tagline', LIMITS.tagline);
  if (tagline) business.tagline = tagline;
  const about = c.str(b.about, 'business.about', LIMITS.about);
  if (about) business.about = about;
  const phoneE164 = c.str(b.phoneE164, 'business.phoneE164', 20);
  if (phoneE164) {
    const compact = phoneE164.replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(compact)) c.errors.push(`business.phoneE164 "${phoneE164}" must look like +919800000000`);
    else business.phoneE164 = compact;
  }
  const phoneDisplay = c.str(b.phoneDisplay, 'business.phoneDisplay', 30);
  if (phoneDisplay) business.phoneDisplay = phoneDisplay;
  const whatsapp = c.str(typeof b.whatsapp === 'number' ? String(b.whatsapp) : b.whatsapp, 'business.whatsapp', 24);
  if (whatsapp) {
    const digits = whatsapp.replace(/\D+/g, '');
    if (digits.length < 10 || digits.length > 15) c.errors.push(`business.whatsapp "${whatsapp}" must have 10 to 15 digits including the country code (e.g. 919800000000)`);
    else {
      if (digits !== whatsapp) c.warnings.push(`business.whatsapp was normalised to digits only: ${digits}`);
      if (digits.length === 10) c.warnings.push('business.whatsapp has 10 digits: add the country code (91 for India) or the link will not open the right chat');
      business.whatsapp = digits;
    }
  }
  const email = c.email(b.email, 'business.email');
  if (email) business.email = email;
  const address = c.str(b.address, 'business.address', LIMITS.text);
  if (address) business.address = address;
  const city = c.str(b.city, 'business.city', 60);
  if (city) business.city = city;
  const mapsUrl = c.url(b.mapsUrl, 'business.mapsUrl');
  if (mapsUrl) business.mapsUrl = mapsUrl;
  const hours = c.arr(b.hours, 'business.hours', LIMITS.hours).map((h, i) => {
    const ho = c.obj(h, `business.hours[${i}]`, true);
    return { days: c.str(ho?.days, `business.hours[${i}].days`, 60, true) ?? '', time: c.str(ho?.time, `business.hours[${i}].time`, 80, true) ?? '' };
  });
  if (hours.length) business.hours = hours;
  const trust = c.arr(b.trustPoints, 'business.trustPoints', LIMITS.trustPoints)
    .map((t, i) => c.str(t, `business.trustPoints[${i}]`, LIMITS.shortText, true))
    .filter((t): t is string => !!t);
  if (trust.length) business.trustPoints = trust;
  const logo = c.image(b.logo, 'business.logo');
  if (logo) business.logo = logo;
  if (!business.whatsapp && !business.phoneE164 && !business.email) {
    c.warnings.push('business has no WhatsApp, phone or email: visitors will have no way to contact the business');
  }

  // theme
  const t = c.obj(o.theme, 'theme', true) ?? {};
  const primary = c.str(t.primary, 'theme.primary', 7, true);
  const accent = c.str(t.accent, 'theme.accent', 7, true);
  if (primary && !isHexColour(primary)) c.errors.push(`theme.primary "${primary}" must be a hex colour like #7a1f3d`);
  if (accent && !isHexColour(accent)) c.errors.push(`theme.accent "${accent}" must be a hex colour like #c9a227`);
  const theme: ClientSiteSpec['theme'] = { primary: (primary ?? '').toLowerCase(), accent: (accent ?? '').toLowerCase() };
  if (t.style !== undefined) {
    if (typeof t.style !== 'string' || !(STYLES as readonly string[]).includes(t.style)) c.errors.push(`theme.style must be one of ${STYLES.join(', ')}`);
    else theme.style = t.style as 'classic' | 'modern' | 'warm';
  }

  // sections
  const spec: ClientSiteSpec = { version: 1, slug: slug ?? '', industry: industry ?? '', business, theme };
  if (demo !== undefined) spec.demo = demo;
  const s = c.obj(o.sections, 'sections');
  if (s) {
    const sections: NonNullable<ClientSiteSpec['sections']> = {};
    const services = c.arr(s.services, 'sections.services', LIMITS.services).map((x, i) => {
      const xo = c.obj(x, `sections.services[${i}]`, true);
      return {
        title: c.str(xo?.title, `sections.services[${i}].title`, LIMITS.shortText, true) ?? '',
        description: c.str(xo?.description, `sections.services[${i}].description`, LIMITS.text) ?? ''
      };
    });
    if (services.length) sections.services = services;
    const team = c.arr(s.team, 'sections.team', LIMITS.team).map((x, i) => {
      const xo = c.obj(x, `sections.team[${i}]`, true);
      const m: { name: string; role: string; bio?: string; image?: string } = {
        name: c.str(xo?.name, `sections.team[${i}].name`, LIMITS.name, true) ?? '',
        role: c.str(xo?.role, `sections.team[${i}].role`, 160) ?? ''
      };
      const bio = c.str(xo?.bio, `sections.team[${i}].bio`, LIMITS.text);
      if (bio) m.bio = bio;
      const image = c.image(xo?.image, `sections.team[${i}].image`);
      if (image) m.image = image;
      return m;
    });
    if (team.length) sections.team = team;
    const gallery = c.arr(s.gallery, 'sections.gallery', LIMITS.gallery).map((x, i) => {
      const xo = c.obj(x, `sections.gallery[${i}]`, true);
      return {
        image: c.image(xo?.image, `sections.gallery[${i}].image`) ?? '',
        alt: c.str(xo?.alt, `sections.gallery[${i}].alt`, 200, true) ?? ''
      };
    }).filter((g) => g.image);
    if (gallery.length) sections.gallery = gallery;
    const testimonials = c.arr(s.testimonials, 'sections.testimonials', LIMITS.testimonials).map((x, i) => {
      const xo = c.obj(x, `sections.testimonials[${i}]`, true);
      const tm: { quote: string; author: string; source?: string } = {
        quote: c.str(xo?.quote, `sections.testimonials[${i}].quote`, 600, true) ?? '',
        author: c.str(xo?.author, `sections.testimonials[${i}].author`, 80, true) ?? ''
      };
      const source = c.str(xo?.source, `sections.testimonials[${i}].source`, 80);
      if (source) tm.source = source;
      return tm;
    });
    if (testimonials.length) sections.testimonials = testimonials;
    const faq = c.arr(s.faq, 'sections.faq', LIMITS.faq).map((x, i) => {
      const xo = c.obj(x, `sections.faq[${i}]`, true);
      return { q: c.str(xo?.q, `sections.faq[${i}].q`, 200, true) ?? '', a: c.str(xo?.a, `sections.faq[${i}].a`, LIMITS.longText, true) ?? '' };
    });
    if (faq.length) sections.faq = faq;
    spec.sections = sections;
  }

  // catalogue
  const cat = c.obj(o.catalogue, 'catalogue');
  if (cat) {
    const enabled = c.bool(cat.enabled, 'catalogue.enabled') ?? false;
    const catalogue: NonNullable<ClientSiteSpec['catalogue']> = { enabled, items: [] };
    const itemLabel = c.str(cat.itemLabel, 'catalogue.itemLabel', 30);
    if (itemLabel) catalogue.itemLabel = itemLabel;
    const askLabel = c.str(cat.askLabel, 'catalogue.askLabel', 30);
    if (askLabel) catalogue.askLabel = askLabel;
    if (cat.priceMode !== undefined) {
      if (typeof cat.priceMode !== 'string' || !(PRICE_MODES as string[]).includes(cat.priceMode)) c.errors.push(`catalogue.priceMode must be one of ${PRICE_MODES.join(', ')}`);
      else catalogue.priceMode = cat.priceMode as PriceMode;
    }
    const cats = c.arr(cat.categories, 'catalogue.categories', LIMITS.categories)
      .map((x, i) => c.str(x, `catalogue.categories[${i}]`, 60, true))
      .filter((x): x is string => !!x);
    if (cats.length) catalogue.categories = cats;
    if (!Array.isArray(cat.items)) {
      if (cat.items !== undefined) c.errors.push('catalogue.items must be a list');
    } else {
      if (cat.items.length > LIMITS.items) c.errors.push(`catalogue.items has ${cat.items.length} entries (max ${LIMITS.items})`);
      const seen = new Map<string, number>();
      cat.items.slice(0, LIMITS.items).forEach((raw, i) => {
        const item = validateItem(c, raw, `catalogue.items[${i}]`);
        if (!item) return;
        if (item.code) {
          const key = item.code.toLowerCase();
          const prev = seen.get(key);
          if (prev !== undefined) c.errors.push(`catalogue.items[${i}].code "${item.code}" is already used by catalogue.items[${prev}]`);
          else seen.set(key, i);
        }
        catalogue.items.push(item);
      });
    }
    if (enabled && catalogue.items.length === 0) c.warnings.push('catalogue is enabled but has no items: the catalogue page is skipped until items are added');
    if (catalogue.categories) {
      const known = new Set(catalogue.categories.map((x) => x.toLowerCase()));
      const extra = [...new Set(catalogue.items.map((it) => it.category).filter((x) => x && !known.has(x.toLowerCase())))];
      if (extra.length) c.warnings.push(`items use categories not in catalogue.categories (shown after the listed ones): ${extra.join(', ')}`);
    }
    if (enabled && catalogue.items.length && !business.whatsapp) c.warnings.push('catalogue is enabled but business.whatsapp is empty: the WhatsApp enquiry buttons are hidden');
    spec.catalogue = catalogue;
  }

  const seoIn = c.obj(o.seo, 'seo');
  if (seoIn) {
    const seo: NonNullable<ClientSiteSpec['seo']> = {};
    const siteUrl = c.url(seoIn.siteUrl, 'seo.siteUrl');
    if (siteUrl) seo.siteUrl = siteUrl;
    const description = c.str(seoIn.description, 'seo.description', 300);
    if (description) seo.description = description;
    const title = c.str(seoIn.title, 'seo.title', 70);
    if (title) seo.title = title;
    const keywords = c.arr(seoIn.keywords, 'seo.keywords', 10)
      .map((k, i) => c.str(k, `seo.keywords[${i}]`, 60, true))
      .filter((k): k is string => !!k);
    if (keywords.length) seo.keywords = keywords;
    spec.seo = seo;
  }

  const pv = c.obj(o.privacy, 'privacy');
  if (pv) {
    const privacy: NonNullable<ClientSiteSpec['privacy']> = {};
    const fiduciaryName = c.str(pv.fiduciaryName, 'privacy.fiduciaryName', LIMITS.name);
    if (fiduciaryName) privacy.fiduciaryName = fiduciaryName;
    const contactEmail = c.email(pv.contactEmail, 'privacy.contactEmail');
    if (contactEmail) privacy.contactEmail = contactEmail;
    const grievanceOfficer = c.str(pv.grievanceOfficer, 'privacy.grievanceOfficer', LIMITS.name);
    if (grievanceOfficer) privacy.grievanceOfficer = grievanceOfficer;
    spec.privacy = privacy;
  }

  const known = new Set(['version', 'slug', 'demo', 'industry', 'business', 'theme', 'sections', 'catalogue', 'seo', 'privacy', '$schema', '$comment']);
  for (const k of Object.keys(o)) if (!known.has(k)) c.warnings.push(`unknown field "${k}" is ignored`);

  if (c.errors.length) return { ok: false, errors: c.errors };
  return { ok: true, spec, warnings: c.warnings };
}
