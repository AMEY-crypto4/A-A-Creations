// Starting points for a client site: the three demo specs (jeweller, clinic, shop) or a blank spec from
// @aa/sitegen's defaultSpec. Fictional parts of the demos are never carried over: the about text, trust
// points, team, testimonials, gallery, maps link, SEO text and the demo flag are dropped, and the client's
// own name, phone, WhatsApp, email and city come from the Studio client record. Generic text the owner must
// confirm (tagline, hours, services, FAQ, example catalogue items) is kept and fingerprinted, so the
// pre-launch checklist can say what still needs the client's own words.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSpec, validateSpec } from '@aa/sitegen';
import { getIndustry, slugify } from '@aa/core';
import type { ClientSiteSpec } from '@aa/core';
import { REPO_ROOT } from '../config.ts';
import { badRequest } from '../errors.ts';

export const TEMPLATE_IDS = ['jeweller', 'clinic', 'shop', 'blank'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const TEMPLATES: Array<{ id: TemplateId; industry: string; title: string; description: string }> = [
  { id: 'jeweller', industry: 'jewellers', title: 'Jeweller', description: 'Design catalogue with metal, purity and weight; prices on request; enquiry list sent on WhatsApp.' },
  { id: 'clinic', industry: 'clinics', title: 'Clinic', description: 'Services, timings and appointment requests on WhatsApp. No enquiry list, no health details.' },
  { id: 'shop', industry: 'shops', title: 'Shop', description: 'Products with prices and an order list sent on WhatsApp.' },
  { id: 'blank', industry: '', title: 'Blank', description: 'Neutral defaults for any industry. You add every section yourself.' }
];

/** The template that fits a client's industry. */
export function suggestTemplate(industry: string): TemplateId {
  return industry === 'jewellers' ? 'jeweller' : industry === 'clinics' ? 'clinic' : industry === 'shops' ? 'shop' : 'blank';
}

function loadDemo(id: Exclude<TemplateId, 'blank'>): ClientSiteSpec {
  const raw = JSON.parse(readFileSync(path.join(REPO_ROOT, 'demos', `${id}.json`), 'utf8')) as unknown;
  const v = validateSpec(raw);
  if (!v.ok) throw new Error(`demos/${id}.json is not a valid spec: ${v.errors.join('; ')}`);
  return v.spec;
}

/** Phone in three forms from what the owner typed in the client record. Indian numbers get +91. */
export function phoneParts(raw: string): { e164: string; display: string; whatsapp: string } | null {
  const trimmed = (raw ?? '').trim();
  let d = trimmed.replace(/\D+/g, '');
  if (!trimmed.startsWith('+')) {
    if (d.length === 11 && d.startsWith('0')) d = `91${d.slice(1)}`;
    else if (d.length === 10) d = `91${d}`;
  }
  if (d.length < 11 || d.length > 15 || d.startsWith('0')) return null;
  const display = d.length === 12 && d.startsWith('91') ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`;
  return { e164: `+${d}`, display, whatsapp: d };
}

export interface ClientFacts {
  business_name: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  /** Not in the clients table today; used if a later migration adds it. */
  address?: string;
}

/** A new spec for a client from a template. */
export function specFromTemplate(template: TemplateId, client: ClientFacts, industryForBlank = ''): ClientSiteSpec {
  const name = client.business_name.trim().slice(0, 120) || 'New business';
  let spec: ClientSiteSpec;
  if (template === 'blank') {
    const industry = getIndustry(industryForBlank) ? industryForBlank : getIndustry(client.industry) ? client.industry : '';
    if (!industry) throw badRequest('Choose an industry for a blank site.', { industry: 'Choose an industry.' });
    spec = defaultSpec(industry, name);
  } else {
    const demo = loadDemo(template);
    spec = {
      version: 1,
      slug: '',
      industry: demo.industry,
      business: { name, ...(demo.business.tagline ? { tagline: demo.business.tagline } : {}), hours: demo.business.hours ?? [], trustPoints: [] },
      theme: { ...demo.theme },
      sections: {
        services: demo.sections?.services ?? [],
        team: [],
        gallery: [],
        testimonials: [],
        faq: demo.sections?.faq ?? []
      },
      seo: {},
      privacy: {}
    };
    if (demo.catalogue) spec.catalogue = { ...demo.catalogue, items: demo.catalogue.items.map((i) => ({ ...i })) };
  }
  spec.slug = slugify(name).slice(0, 60).replace(/-+$/, '') || 'client-site';
  const phone = phoneParts(client.phone);
  if (phone) {
    spec.business.phoneE164 = phone.e164;
    spec.business.phoneDisplay = phone.display;
    spec.business.whatsapp = phone.whatsapp;
  }
  if (client.email) spec.business.email = client.email;
  if (client.city) spec.business.city = client.city.slice(0, 60);
  if (client.address) spec.business.address = client.address.slice(0, 400);
  return spec;
}

/** Text that came from the template, as "kind:value" strings (stored with the site). */
export function templateText(spec: ClientSiteSpec): string[] {
  const out: string[] = [];
  const b = spec.business;
  if (b.tagline) out.push(`tagline:${b.tagline}`);
  for (const h of b.hours ?? []) out.push(`hours:${h.days}|${h.time}`);
  for (const s of spec.sections?.services ?? []) {
    out.push(`service:${s.title}`);
    if (s.description) out.push(`service:${s.description}`);
  }
  for (const f of spec.sections?.faq ?? []) out.push(`faq:${f.q}`, `faq:${f.a}`);
  for (const i of spec.catalogue?.items ?? []) out.push(`item:${i.code}|${i.name}`);
  return out;
}

/** Where template text is still in use: counts per kind ("tagline", "hours", "service", "faq", "item"). */
export function templateLeft(spec: ClientSiteSpec, fingerprints: string[]): Record<string, number> {
  if (!fingerprints.length) return {};
  const have = new Set(templateText(spec));
  const left: Record<string, number> = {};
  for (const f of new Set(fingerprints)) {
    if (!have.has(f)) continue;
    const kind = f.slice(0, f.indexOf(':'));
    left[kind] = (left[kind] ?? 0) + 1;
  }
  return left;
}
