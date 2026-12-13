// Message templates: categories, channels, {{variables}} and the consent gate. Shared by the UI (fill, preview,
// buttons) and the server (validation, tests).

export const TEMPLATE_CATEGORIES = ['outreach', 'follow_up', 'audit', 'quote', 'payment', 'review', 'festive', 'consent', 'referral', 'social', 'other'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];
export const TEMPLATE_CATEGORY_LABEL: Record<TemplateCategory, string> = {
  outreach: 'First contact',
  follow_up: 'Follow-up',
  audit: 'Audit sent',
  quote: 'Quote',
  payment: 'Payment',
  review: 'Reviews',
  festive: 'Festive greetings',
  consent: 'Opt-in / opt-out',
  referral: 'Referral',
  social: 'Google / social posts',
  other: 'Other'
};

export const TEMPLATE_CHANNELS = ['whatsapp', 'email', 'review_reply', 'social_post'] as const;
export type TemplateChannel = (typeof TEMPLATE_CHANNELS)[number];
export const TEMPLATE_CHANNEL_LABEL: Record<TemplateChannel, string> = { whatsapp: 'WhatsApp', email: 'Email', review_reply: 'Review reply', social_post: 'Post' };

export const TEMPLATE_PURPOSES = ['marketing', 'service'] as const;
export type TemplatePurpose = (typeof TEMPLATE_PURPOSES)[number];
export const TEMPLATE_AUDIENCES = ['contact', 'customers'] as const;
export type TemplateAudience = (typeof TEMPLATE_AUDIENCES)[number];
export const TEMPLATE_LANGUAGES = ['en', 'hi', 'mr'] as const;
export type TemplateLanguage = (typeof TEMPLATE_LANGUAGES)[number];
export const TEMPLATE_LANGUAGE_LABEL: Record<TemplateLanguage, string> = { en: 'English', hi: 'Hindi', mr: 'Marathi' };

export interface MessageTemplate {
  id: number;
  seed_key: string | null;
  title: string;
  category: TemplateCategory;
  channel: TemplateChannel;
  purpose: TemplatePurpose;
  audience: TemplateAudience;
  language: TemplateLanguage;
  is_draft: number;
  subject: string;
  body: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  /** Seeded template whose text differs from the shipped one. */
  modified?: boolean;
}

/** Variables filled from Studio records. Anything else in {{ }} becomes a box to type in. */
export const KNOWN_VARIABLES: Record<string, string> = {
  'contact.name': 'Contact person (or the business name)',
  'contact.first_name': 'First name of the contact',
  'contact.business': 'Business name',
  'contact.city': 'City',
  'owner.name': 'Your name (Business profile)',
  'owner.business': 'Your business name',
  'owner.phone': 'Your phone',
  'owner.email': 'Your email',
  'owner.website': 'Your website',
  'quote.number': 'Quote number',
  'quote.title': 'Quote title',
  'quote.total': 'Quote total',
  'quote.valid_until': 'Quote valid until',
  'invoice.number': 'Invoice number',
  'invoice.total': 'Invoice total',
  'invoice.balance': 'Balance due',
  'invoice.due_date': 'Invoice due date'
};

const VAR_RE = /\{\{\s*([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?)\s*\}\}/gi;

/** lead.* and client.* are aliases of contact.* (whoever is picked). */
export function canonicalVar(name: string): string {
  const n = name.toLowerCase();
  return n.startsWith('lead.') || n.startsWith('client.') ? `contact.${n.split('.')[1]}` : n;
}

/** Variables used in a template, in order of first use (canonical names). */
export function templateVariables(...texts: string[]): string[] {
  const seen: string[] = [];
  for (const text of texts) for (const m of text.matchAll(VAR_RE)) {
    const v = canonicalVar(m[1] as string);
    if (!seen.includes(v)) seen.push(v);
  }
  return seen;
}

/** Replaces every {{variable}} that has a non-empty value; the rest stay as typed and are listed in missing. */
export function fillTemplate(text: string, values: Record<string, string>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const out = text.replace(VAR_RE, (whole, raw: string) => {
    const key = canonicalVar(raw);
    const value = (values[key] ?? '').trim();
    if (value) return value;
    if (!missing.includes(key)) missing.push(key);
    return whole;
  });
  return { text: out, missing };
}

export interface ConsentTarget {
  kind: 'lead' | 'client';
  do_not_contact: number | boolean;
  whatsapp_opt_in_at: string | null;
  marketing_withdrawn_at: string | null;
  consent_marketing: number | null;
}

export interface ConsentGate {
  level: 'ok' | 'warn' | 'block';
  allowed: boolean;
  reasons: string[];
}

const gate = (level: ConsentGate['level'], ...reasons: string[]): ConsentGate => ({ level, allowed: level !== 'block', reasons });

/**
 * Can this template go to this person on this channel? Marketing needs no do-not-contact, no withdrawal and,
 * on WhatsApp, a recorded opt-in. Service messages (payment reminders, a quote they asked for) stay allowed for
 * clients even when marketing is off. Review replies, posts and texts for a client's customers are not sent to
 * the person picked, so they are never gated.
 */
export function consentGate(target: ConsentTarget | null, purpose: TemplatePurpose, channel: TemplateChannel, audience: TemplateAudience = 'contact'): ConsentGate {
  if (!target || audience === 'customers' || channel === 'review_reply' || channel === 'social_post') return gate('ok');
  const dnc = !!target.do_not_contact;
  if (purpose === 'marketing') {
    if (dnc) return gate('block', 'Marked do not contact. Marketing messages are off for this person.');
    if (target.marketing_withdrawn_at) return gate('block', `Withdrew marketing consent on ${target.marketing_withdrawn_at.slice(0, 10)}.`);
    if (channel === 'whatsapp' && !target.whatsapp_opt_in_at) {
      return gate('block', 'No WhatsApp opt-in recorded. Record it on the record first (for example they messaged you first or agreed in person), or use email.');
    }
    if (channel === 'email' && target.consent_marketing !== 1) return gate('warn', 'No marketing consent recorded. Keep it to one relevant business email and stop if they ask.');
    return gate('ok');
  }
  if (dnc) {
    return target.kind === 'client'
      ? gate('warn', 'Marked do not contact. Send only what is needed for work they asked for (invoices, delivery).')
      : gate('block', 'Marked do not contact.');
  }
  if (channel === 'whatsapp' && !target.whatsapp_opt_in_at && target.kind === 'lead') return gate('warn', 'No WhatsApp opt-in recorded. Send this only if they asked you for it.');
  return gate('ok');
}
