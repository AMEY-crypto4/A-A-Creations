// Leads: list/filter, create/edit/delete, notes timeline, convert to client (the timeline moves with it),
// imports (generic template incl. the sales playbook's LEADS-TEMPLATE.csv, the website's Netlify Forms
// export with consent records, and phone contacts as vCard .vcf) and CSV export. Rows from the website's
// data-request form are logged as data requests (server/dsr.ts), never as leads.
import { createHash } from 'node:crypto';
import { industries } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, conflict, notFound } from '../errors.ts';
import { emailField, isValidDate, paramId, parse, phoneField, urlField, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity, phoneKey, today } from '../util.ts';
import { GENERIC_COLUMNS, IMPORT_FIELDS, defaultMapping, detectFormat, parseBool, parseCsv, toCsv } from '../csv.ts';
import type { ImportField, ImportFormat, ImportMapping } from '../csv.ts';
import { looksLikeVCard, vcardRows } from '../vcard.ts';
import { DSR_TYPE_LABEL, isDataRequestForm, logDataRequest, toDataRequest } from '../dsr.ts';
import type { DataRequest } from '../dsr.ts';
import { EMAIL_RE, LEAD_SOURCES, LEAD_SOURCE_LABEL, LEAD_STATUSES, LEAD_STATUS_LABEL } from '../../shared/constants.ts';
import type { LeadSource, LeadStatus } from '../../shared/constants.ts';
import { LEAD_PRIORITIES } from '../../shared/cadence.ts';
import type { LeadPriority } from '../../shared/cadence.ts';

export interface LeadRow {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  website: string;
  instagram: string;
  source: LeadSource;
  status: LeadStatus;
  follow_up_date: string | null;
  notes: string;
  consent_service: number | null;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  notice_version: string;
  submitted_at: string;
  source_page: string;
  form_name: string;
  client_id: number | null;
  priority: LeadPriority;
  tags: string;
  source_ref: string;
  website_score: number | null;
  first_contacted_on: string | null;
  last_contacted_at: string | null;
  contact_count: number;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
  lost_reason: string;
  created_at: string;
  updated_at: string;
}

const INDUSTRY_IDS = industries.map((i) => i.id);

const industryField = v.str({
  max: 40,
  check: (s) => (s === 'other' || INDUSTRY_IDS.includes(s) ? '' : 'Choose an industry from the list.')
});

/** "Retail, wholesale-mfg;TOOL web" -> "retail, wholesale-mfg, tool-web". At most 12 tags of 30 characters. */
export function normTags(raw: string): string {
  const seen = new Set<string>();
  for (const part of raw.split(/[,;|]/)) {
    const t = part
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9+\-_ ]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 30);
    if (t) seen.add(t);
    if (seen.size >= 12) break;
  }
  return [...seen].join(', ');
}

const tagsField = (value: unknown, path: string, errors: Record<string, string>) => normTags(v.str({ max: 400 })(value, path, errors));

const leadShape = {
  business_name: v.str({ max: 120, required: true }),
  contact_name: v.str({ max: 100 }),
  phone: phoneField,
  email: emailField,
  city: v.str({ max: 80 }),
  industry: industryField,
  website: urlField,
  instagram: v.str({ max: 200 }),
  source: v.enumOf(LEAD_SOURCES, { default: 'other' }),
  status: v.enumOf(LEAD_STATUSES, { default: 'new' }),
  follow_up_date: v.date(),
  notes: v.str({ max: 2000, oneLine: false }),
  priority: v.enumOf(LEAD_PRIORITIES, { default: 'warm' }),
  tags: tagsField,
  source_ref: v.str({ max: 200 }),
  website_score: v.optNum({ min: 0, max: 100, integer: true }),
  whatsapp_opt_in_at: v.date(),
  do_not_contact: v.bool({ default: false }),
  lost_reason: v.str({ max: 100 })
};

export function getLead(app: AppContext, id: number): LeadRow {
  const lead = one<LeadRow>(app.db, 'SELECT * FROM leads WHERE id = ?', id);
  if (!lead) throw notFound('Lead not found.');
  return lead;
}

interface LeadFilters {
  q: string;
  status: string;
  industry: string;
  source: string;
  due: string;
  priority: string;
  contacted: string;
}

function filtersFrom(input: URLSearchParams | Record<string, unknown>): LeadFilters {
  const get = (k: string) => {
    const val = input instanceof URLSearchParams ? input.get(k) : input[k];
    return typeof val === 'string' ? val.slice(0, 100) : '';
  };
  return { q: get('q').trim(), status: get('status'), industry: get('industry'), source: get('source'), due: get('due'), priority: get('priority'), contacted: get('contacted') };
}

function queryLeads(app: AppContext, f: LeadFilters, limit = 1000): LeadRow[] {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (f.q) {
    const like = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const digits = f.q.replace(/\D/g, '');
    where.push(
      `(business_name LIKE ? ESCAPE '\\' OR contact_name LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\'${digits.length >= 4 ? " OR REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '') LIKE ?" : ''})`
    );
    params.push(like, like, like, like, like);
    if (digits.length >= 4) params.push(`%${digits}%`);
  }
  if ((LEAD_STATUSES as readonly string[]).includes(f.status)) {
    where.push('status = ?');
    params.push(f.status);
  } else if (f.status === 'open') {
    where.push("status NOT IN ('won', 'lost')");
  }
  if (f.industry) {
    where.push('industry = ?');
    params.push(f.industry);
  }
  if ((LEAD_SOURCES as readonly string[]).includes(f.source)) {
    where.push('source = ?');
    params.push(f.source);
  }
  if ((LEAD_PRIORITIES as readonly string[]).includes(f.priority)) {
    where.push('priority = ?');
    params.push(f.priority);
  }
  if (f.contacted === 'never') where.push('contact_count = 0');
  else if (f.contacted === 'yes') where.push('contact_count > 0');
  else if (f.contacted === 'dnc') where.push('do_not_contact = 1');
  const t = today(app);
  if (f.due === 'overdue') {
    where.push("follow_up_date < ? AND status NOT IN ('won', 'lost')");
    params.push(t);
  } else if (f.due === 'today') {
    where.push('follow_up_date = ?');
    params.push(t);
  } else if (f.due === 'due') {
    where.push("follow_up_date <= ? AND status NOT IN ('won', 'lost')");
    params.push(t);
  } else if (f.due === 'upcoming') {
    where.push('follow_up_date > ?');
    params.push(t);
  } else if (f.due === 'none') {
    where.push('follow_up_date IS NULL');
  }
  const sql = `SELECT * FROM leads ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY CASE WHEN follow_up_date IS NULL THEN 1 ELSE 0 END, follow_up_date,
      CASE priority WHEN 'hot' THEN 0 WHEN 'warm' THEN 1 ELSE 2 END, updated_at DESC LIMIT ${Math.floor(limit)}`;
  return all<LeadRow>(app.db, sql, ...params);
}

// ---------------------------------------------------------------------------
// Import helpers
// ---------------------------------------------------------------------------

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchIndustry(raw: string): string {
  const s = norm(raw);
  if (!s) return '';
  for (const i of industries) {
    if (norm(i.id) === s || norm(i.name) === s || norm(i.singular) === s) return i.id;
  }
  for (const i of industries) {
    if (s.includes(norm(i.singular)) || norm(i.name).includes(s)) return i.id;
  }
  return 'other';
}

export function matchSource(raw: string, fallback: LeadSource): LeadSource {
  const s = norm(raw);
  if (!s) return fallback;
  for (const id of LEAD_SOURCES) if (norm(id) === s || norm(LEAD_SOURCE_LABEL[id]) === s) return id;
  if (/walk/.test(s)) return 'walk_in';
  if (/refer/.test(s)) return 'referral';
  if (/insta|^ig$/.test(s)) return 'instagram';
  if (/google|maps|gmb|gbp/.test(s)) return 'google_maps';
  if (/website|web form|site|form/.test(s)) return 'website_form';
  if (/cold|call|phone/.test(s)) return 'cold_call';
  if (/whats|^wa$/.test(s)) return 'whatsapp';
  return 'other';
}

export function matchStatus(raw: string): LeadStatus {
  const s = norm(raw);
  if (!s) return 'new';
  for (const id of LEAD_STATUSES) if (norm(id) === s || norm(LEAD_STATUS_LABEL[id]) === s) return id;
  if (/convert|won|client/.test(s)) return 'won';
  if (/not interested|lost|dead|no/.test(s)) return 'lost';
  if (/follow/.test(s)) return 'follow_up';
  if (/audit/.test(s)) return 'audit_sent';
  if (/contact|interest/.test(s)) return 'contacted';
  return 'new';
}

export function matchPriority(raw: string): LeadPriority {
  const s = norm(raw);
  if (/^(hot|high|h|1|a)$/.test(s)) return 'hot';
  if (/^(cold|low|l|3|c)$/.test(s)) return 'cold';
  return 'warm';
}

function parseDateLoose(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (isValidDate(s.slice(0, 10)) && (s.length === 10 || /^\d{4}-\d{2}-\d{2}[T ]/.test(s))) return s.slice(0, 10);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) {
    const iso = `${m[3]}-${(m[2] as string).padStart(2, '0')}-${(m[1] as string).padStart(2, '0')}`;
    return isValidDate(iso) ? iso : null;
  }
  return null;
}

function cleanUrl(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s) && /^[\w-]+(\.[\w-]+)+/.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString().slice(0, 300) : '';
  } catch {
    return '';
  }
}

/**
 * Reads the playbook's header tags from the notes' first line:
 * "SEG=retail | TOOL=web | WA-CONSENT=2026-12-12 | ..." and "OPT-OUT".
 */
export function notesTags(notes: string): { tags: string[]; waConsent: string | null; optOut: boolean } {
  const tags: string[] = [];
  let waConsent: string | null = null;
  for (const m of notes.matchAll(/\b(SEG|TOOL)=([A-Za-z0-9+\-_/]+)/g)) {
    for (const t of (m[2] as string).split('/')) tags.push(t.toLowerCase());
  }
  const wa = /\bWA-CONSENT=(\d{4}-\d{2}-\d{2})\b/.exec(notes);
  if (wa && isValidDate(wa[1] as string)) waConsent = wa[1] as string;
  return { tags, waConsent, optOut: /\bOPT-OUT\b/.test(notes) };
}

export interface ImportedLead {
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  website: string;
  instagram: string;
  source: LeadSource;
  status: LeadStatus;
  follow_up_date: string | null;
  notes: string;
  consent_service: boolean | null;
  consent_marketing: boolean | null;
  notice_version: string;
  submitted_at: string;
  source_page: string;
  form_name: string;
  priority: LeadPriority;
  tags: string;
  source_ref: string;
  website_score: number | null;
  whatsapp_opt_in_at: string | null;
  do_not_contact: boolean;
}

const cap = (s: string, n: number) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, n);
const oneLine = (s: string, n: number) => cap(s.replace(/\s*[\r\n]+\s*/g, ' '), n);

export function rowToLead(row: string[], headers: string[], mapping: ImportMapping, format: ImportFormat): { lead: ImportedLead | null; warnings: string[]; error: string } {
  const index = new Map(headers.map((h, i) => [h, i]));
  const get = (f: ImportField): string => {
    const col = mapping[f];
    if (!col) return '';
    const i = index.get(col);
    const raw = i === undefined ? '' : (row[i] ?? '');
    // Undo the formula guard our own export adds ('+91..., '=...), so exports re-import cleanly.
    return /^'[=+\-@\t\r]/.test(raw) ? raw.slice(1) : raw;
  };
  const has = (f: ImportField) => !!mapping[f] && index.has(mapping[f]);
  const warnings: string[] = [];
  const contact = oneLine(get('contact_name'), 100);
  const business = oneLine(get('business_name'), 120) || contact;
  if (!business) return { lead: null, warnings, error: 'No business or contact name.' };

  let phone = oneLine(get('phone'), 20);
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) {
    warnings.push('Phone dropped (bad format).');
    phone = '';
  } else if (phone && /^[0\s()+-]+$/.test(phone)) {
    warnings.push('Phone dropped (placeholder number).');
    phone = '';
  }
  let email = oneLine(get('email'), 254).toLowerCase();
  if (email && !EMAIL_RE.test(email)) {
    warnings.push('Email dropped (bad format).');
    email = '';
  }
  let website = cleanUrl(get('website'));
  let instagram = oneLine(get('instagram'), 200);
  if (website && /(^|\.)instagram\.com$/i.test(new URL(website).hostname)) {
    if (!instagram) instagram = website;
    website = '';
  }
  const consent = (f: ImportField): boolean | null => {
    if (!has(f)) return null;
    const raw = get(f).trim().toLowerCase();
    if (['n/a', 'na', 'not applicable', '-'].includes(raw)) return null;
    const b = parseBool(raw);
    if (b === null) warnings.push(`${f} not understood; treated as not given.`);
    return b ?? false;
  };
  const notes = cap(get('notes'), 2000);
  const fromNotes = notesTags(notes);
  let score: number | null = null;
  const scoreRaw = get('website_score').trim();
  if (scoreRaw) {
    const n = Number(scoreRaw);
    if (Number.isInteger(n) && n >= 0 && n <= 100) score = n;
    else warnings.push('Website score dropped (use a whole number 0 to 100).');
  }
  const optIn = parseDateLoose(get('whatsapp_opt_in_at')) ?? fromNotes.waConsent;
  const dnc = (has('do_not_contact') ? parseBool(get('do_not_contact')) === true : false) || fromNotes.optOut;
  const lead: ImportedLead = {
    business_name: business,
    contact_name: contact,
    phone,
    email,
    city: oneLine(get('city'), 80),
    industry: matchIndustry(get('industry')),
    website,
    instagram,
    source: matchSource(get('source'), format === 'netlify' ? 'website_form' : 'other'),
    status: matchStatus(get('status')),
    follow_up_date: dnc ? null : parseDateLoose(get('follow_up_date')),
    notes,
    consent_service: consent('consent_service'),
    consent_marketing: consent('consent_marketing'),
    notice_version: oneLine(get('notice_version'), 40),
    submitted_at: oneLine(get('submitted_at'), 40),
    source_page: oneLine(get('source_page'), 300),
    form_name: oneLine(get('form_name'), 60),
    priority: matchPriority(get('priority')),
    tags: normTags([get('tags'), ...fromNotes.tags].filter(Boolean).join(',')),
    source_ref: oneLine(get('source_ref'), 200),
    website_score: score,
    whatsapp_opt_in_at: optIn,
    do_not_contact: dnc
  };
  return { lead, warnings, error: '' };
}

/** Website data-request form rows (Netlify export, form = data-request): a data request, never a lead. */
function dataRequestRow(app: AppContext, row: string[], headers: string[], mapping: ImportMapping, format: ImportFormat): { request: DataRequest | null; error: string } | null {
  if (format !== 'netlify') return null;
  const index = new Map(headers.map((h, i) => [h, i]));
  const get = (f: ImportField): string => {
    const col = mapping[f];
    const i = col ? index.get(col) : undefined;
    return i === undefined ? '' : (row[i] ?? '');
  };
  if (!isDataRequestForm(get('form_name'))) return null;
  return toDataRequest(
    {
      type: get('request_type'),
      received_at: get('submitted_at'),
      name: get('contact_name') || get('business_name'),
      phone: get('phone'),
      email: get('email'),
      message: get('notes'),
      form_name: get('form_name'),
      source_page: get('source_page'),
      notice_version: get('notice_version')
    },
    isoNow(app)
  );
}

/** Withdraw-consent requests already logged, to keep an older form submission from re-granting marketing consent. */
function withdrawalFor(app: AppContext, lead: { phone: string; email: string; submitted_at: string }): string | null {
  const pk = phoneKey(lead.phone);
  const hit = all<{ phone: string; email: string; received_at: string }>(
    app.db,
    "SELECT phone, email, received_at FROM dsr_requests WHERE request_type = 'withdraw-consent' ORDER BY received_at DESC"
  ).find((d) => ((pk.length >= 7 && phoneKey(d.phone) === pk) || (!!lead.email && d.email === lead.email)) && (lead.submitted_at || '') <= d.received_at);
  return hit?.received_at ?? null;
}

interface DupIndex {
  byPhone: Map<string, { id: number; business_name: string }>;
  byEmail: Map<string, { id: number; business_name: string }>;
}

function buildDupIndex(app: AppContext): DupIndex {
  const idx: DupIndex = { byPhone: new Map(), byEmail: new Map() };
  for (const l of all<{ id: number; business_name: string; phone: string; email: string }>(app.db, 'SELECT id, business_name, phone, email FROM leads')) {
    const pk = phoneKey(l.phone);
    if (pk.length >= 7 && !idx.byPhone.has(pk)) idx.byPhone.set(pk, l);
    if (l.email && !idx.byEmail.has(l.email.toLowerCase())) idx.byEmail.set(l.email.toLowerCase(), l);
  }
  return idx;
}

function findDup(idx: DupIndex, lead: ImportedLead): { id: number; business_name: string } | null {
  const pk = phoneKey(lead.phone);
  if (pk.length >= 7 && idx.byPhone.has(pk)) return idx.byPhone.get(pk) ?? null;
  if (lead.email && idx.byEmail.has(lead.email)) return idx.byEmail.get(lead.email) ?? null;
  return null;
}

function remember(idx: DupIndex, id: number, lead: ImportedLead): void {
  const pk = phoneKey(lead.phone);
  if (pk.length >= 7 && !idx.byPhone.has(pk)) idx.byPhone.set(pk, { id, business_name: lead.business_name });
  if (lead.email && !idx.byEmail.has(lead.email)) idx.byEmail.set(lead.email, { id, business_name: lead.business_name });
}

export function subjectHash(lead: { email: string; phone: string }): { hash: string; kind: 'email' | 'phone' } | null {
  if (lead.email) return { hash: createHash('sha256').update(lead.email.trim().toLowerCase()).digest('hex'), kind: 'email' };
  const digits = lead.phone.replace(/\D+/g, '');
  if (digits) return { hash: createHash('sha256').update(digits).digest('hex'), kind: 'phone' };
  return null;
}

/** One consent_records row per consented purpose. Re-importing the same submission adds nothing. */
function insertConsents(app: AppContext, leadId: number, lead: ImportedLead): number {
  const subject = subjectHash(lead);
  if (!subject) return 0;
  const givenAt = lead.submitted_at || isoNow(app);
  const purposes: string[] = [];
  if (lead.consent_service) purposes.push('service_enquiry');
  if (lead.consent_marketing) purposes.push('marketing');
  let n = 0;
  for (const purpose of purposes) {
    n += run(
      app.db,
      `INSERT OR IGNORE INTO consent_records (given_at, notice_version, purpose, channel, subject_hash, subject_kind, form_name, source_page, lead_id, imported_at)
       VALUES (?, ?, ?, 'website', ?, ?, ?, ?, ?, ?)`,
      givenAt,
      lead.notice_version || 'unknown',
      purpose,
      subject.hash,
      subject.kind,
      lead.form_name,
      lead.source_page,
      leadId,
      isoNow(app)
    ).changes;
  }
  return n;
}

const mappingShape = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, v.str({ max: 120 })])) as Record<ImportField, ReturnType<typeof v.str>>;

const mappingValidator = v.obj(mappingShape);
const optionalMapping = (value: unknown, path: string, errors: Record<string, string>) =>
  value === undefined || value === null ? null : mappingValidator(value, path, errors);

function parseImportBody(body: unknown, withMapping: boolean) {
  const b = parse(
    {
      csv: v.str({ max: 2_000_000, required: true, oneLine: false }),
      format: v.enumOf(['auto', 'generic', 'netlify', 'vcard'] as const, { default: 'auto' }),
      duplicates: v.enumOf(['skip', 'update', 'create'] as const, { default: 'skip' }),
      mapping: optionalMapping
    },
    body
  );
  const isVCard = b.format === 'vcard' || (b.format === 'auto' && looksLikeVCard(b.csv));
  let rows: string[][];
  try {
    rows = isVCard ? vcardRows(b.csv) : parseCsv(b.csv);
  } catch (err) {
    throw badRequest(err instanceof Error ? err.message : 'Could not read the file.');
  }
  if (isVCard && rows.length < 2) throw badRequest('No contacts found in the vCard file.');
  if (rows.length < 2) throw badRequest('The CSV needs a header row and at least one data row.');
  if (rows.length > 5001) throw badRequest('Import at most 5000 rows at a time.');
  const headers = (rows[0] as string[]).map((h) => h.trim());
  const format: ImportFormat = isVCard ? 'vcard' : b.format === 'auto' ? detectFormat(headers) : (b.format as ImportFormat);
  const auto = defaultMapping(format, headers);
  let mapping: ImportMapping = auto;
  if (withMapping && b.mapping) {
    mapping = { ...auto };
    for (const f of IMPORT_FIELDS) {
      const col = (b.mapping as Record<string, string>)[f] ?? '';
      mapping[f] = headers.includes(col) ? col : '';
    }
  }
  return { headers, rows: rows.slice(1), format, mapping, duplicates: b.duplicates };
}

const FORMAT_LABEL: Record<ImportFormat, string> = { generic: 'CSV', netlify: 'website form export', vcard: 'phone contacts (vCard)' };

export default function leadRoutes(r: Router): void {
  r.get('/api/leads', (ctx) => {
    const leads = queryLeads(ctx.app, filtersFrom(ctx.query));
    return { leads, today: today(ctx.app) };
  });

  r.post('/api/leads', (ctx) => {
    const me = currentUser(ctx);
    const b = parse(leadShape, ctx.body);
    const app = ctx.app;
    const id = tx(app.db, () => {
      const now = isoNow(app);
      const newId = run(
        app.db,
        `INSERT INTO leads (business_name, contact_name, phone, email, city, industry, website, instagram, source, status, follow_up_date, notes,
          priority, tags, source_ref, website_score, whatsapp_opt_in_at, do_not_contact, lost_reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b.business_name, b.contact_name, b.phone, b.email, b.city, b.industry, b.website, b.instagram, b.source, b.status,
        b.do_not_contact ? null : b.follow_up_date, b.notes, b.priority, b.tags, b.source_ref, b.website_score, b.whatsapp_opt_in_at,
        b.do_not_contact, b.status === 'lost' ? b.lost_reason : '', now, now
      ).lastInsertRowid;
      logActivity(app, { leadId: newId, kind: 'created', summary: `Lead added (${LEAD_SOURCE_LABEL[b.source]})` });
      audit(app.db, now, { actor: me, action: 'lead_create', targetType: 'lead', targetId: newId });
      return newId;
    });
    return { lead: getLead(app, id) };
  });

  r.get('/api/leads/template.csv', () =>
    rawReply(toCsv([GENERIC_COLUMNS]), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="leads-template.csv"' })
  );

  r.get('/api/leads/:id', (ctx) => {
    const app = ctx.app;
    const lead = getLead(app, paramId(ctx.params.id));
    const activities = all(app.db, 'SELECT id, at, kind, summary, channel, outcome FROM activities WHERE lead_id = ? ORDER BY at DESC, id DESC LIMIT 300', lead.id);
    const consents = all(app.db, 'SELECT id, given_at, notice_version, purpose, channel, form_name, source_page FROM consent_records WHERE lead_id = ? ORDER BY given_at DESC', lead.id);
    const client = lead.client_id ? one(app.db, 'SELECT id, business_name, stage FROM clients WHERE id = ?', lead.client_id) : null;
    return { lead, activities, consents, client, today: today(app) };
  });

  r.put('/api/leads/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(leadShape, ctx.body);
    tx(app.db, () => {
      const before = getLead(app, id);
      const now = isoNow(app);
      const followUp = b.do_not_contact ? null : b.follow_up_date;
      run(
        app.db,
        `UPDATE leads SET business_name = ?, contact_name = ?, phone = ?, email = ?, city = ?, industry = ?, website = ?, instagram = ?, source = ?, status = ?,
         follow_up_date = ?, notes = ?, priority = ?, tags = ?, source_ref = ?, website_score = ?, whatsapp_opt_in_at = ?, do_not_contact = ?, lost_reason = ?,
         updated_at = ? WHERE id = ?`,
        b.business_name, b.contact_name, b.phone, b.email, b.city, b.industry, b.website, b.instagram, b.source, b.status,
        followUp, b.notes, b.priority, b.tags, b.source_ref, b.website_score, b.whatsapp_opt_in_at, b.do_not_contact,
        b.status === 'lost' ? b.lost_reason : '', now, id
      );
      const after = { ...b, follow_up_date: followUp, do_not_contact: b.do_not_contact ? 1 : 0, lost_reason: b.status === 'lost' ? b.lost_reason : '' };
      const changed = (Object.keys(after) as Array<keyof typeof after>).filter((k) => (before[k] ?? null) !== (after[k] ?? null));
      if (before.status !== b.status) {
        logActivity(app, { leadId: id, kind: 'status', summary: `Status: ${LEAD_STATUS_LABEL[before.status]} → ${LEAD_STATUS_LABEL[b.status]}${b.status === 'lost' && b.lost_reason ? ` (${b.lost_reason})` : ''}` });
      }
      if (before.follow_up_date !== followUp && followUp) {
        logActivity(app, { leadId: id, kind: 'follow_up', summary: `Follow-up set for ${followUp}` });
      }
      if (!before.do_not_contact && b.do_not_contact) logActivity(app, { leadId: id, kind: 'status', summary: 'Marked do not contact' });
      if (before.do_not_contact && !b.do_not_contact) logActivity(app, { leadId: id, kind: 'status', summary: 'Do not contact removed' });
      if (!before.whatsapp_opt_in_at && b.whatsapp_opt_in_at) logActivity(app, { leadId: id, kind: 'consent', summary: `WhatsApp opt-in logged (${b.whatsapp_opt_in_at})` });
      if (changed.length) audit(app.db, now, { actor: me, action: 'lead_update', targetType: 'lead', targetId: id, details: { fields: changed } });
    });
    return { lead: getLead(app, id) };
  });

  r.delete('/api/leads/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      getLead(app, id);
      // History that also belongs to a client (converted leads) stays on the client's timeline.
      run(app.db, 'UPDATE activities SET lead_id = NULL WHERE lead_id = ? AND client_id IS NOT NULL', id);
      run(app.db, 'DELETE FROM leads WHERE id = ?', id);
      audit(app.db, isoNow(app), { actor: me, action: 'lead_delete', targetType: 'lead', targetId: id });
    });
    return { ok: true };
  });

  r.post('/api/leads/:id/notes', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ text: v.str({ max: 1000, required: true, oneLine: false }) }, ctx.body);
    tx(app.db, () => {
      const lead = getLead(app, id);
      logActivity(app, { leadId: id, clientId: lead.client_id, kind: 'note', summary: b.text });
      run(app.db, 'UPDATE leads SET updated_at = ? WHERE id = ?', isoNow(app), id);
    });
    return { ok: true };
  });

  r.post('/api/leads/:id/convert', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const clientId = tx(app.db, () => {
      const lead = getLead(app, id);
      if (lead.client_id) throw conflict('This lead is already a client.');
      const now = isoNow(app);
      const stage = lead.status === 'audit_sent' ? 'audit_sent' : 'lead';
      const cid = run(
        app.db,
        `INSERT INTO clients (business_name, contact_name, phone, email, city, industry, website, instagram, notes, stage, stage_changed_at,
          follow_up_date, first_contacted_on, last_contacted_at, contact_count, whatsapp_opt_in_at, do_not_contact, consent_marketing, marketing_withdrawn_at,
          created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        lead.business_name, lead.contact_name, lead.phone, lead.email, lead.city, lead.industry, lead.website, lead.instagram, lead.notes, stage, now,
        lead.follow_up_date, lead.first_contacted_on, lead.last_contacted_at, lead.contact_count, lead.whatsapp_opt_in_at, lead.do_not_contact,
        lead.consent_marketing, lead.marketing_withdrawn_at, now, now
      ).lastInsertRowid;
      run(app.db, "UPDATE leads SET client_id = ?, status = 'won', follow_up_date = NULL, updated_at = ? WHERE id = ?", cid, now, id);
      // The lead's history (contacts, notes, status changes) becomes part of the client's timeline.
      run(app.db, 'UPDATE activities SET client_id = ? WHERE lead_id = ? AND client_id IS NULL', cid, id);
      logActivity(app, { leadId: id, clientId: cid, kind: 'conversion', summary: `Converted to a client (lead came from ${LEAD_SOURCE_LABEL[lead.source]})`, refType: 'client', refId: cid });
      audit(app.db, now, { actor: me, action: 'lead_convert', targetType: 'lead', targetId: id, details: { to: `client:${cid}` } });
      return cid;
    });
    return { clientId };
  });

  r.post(
    '/api/leads/import/preview',
    (ctx) => {
      const hasMapping = !!ctx.body && typeof ctx.body === 'object' && 'mapping' in (ctx.body as object);
      const { headers, rows, format, mapping } = parseImportBody(ctx.body, hasMapping);
      const idx = buildDupIndex(ctx.app);
      let errors = 0;
      let duplicates = 0;
      let dataRequests = 0;
      const preview = rows.map((row, i) => {
        const dr = dataRequestRow(ctx.app, row, headers, mapping, format);
        if (dr) {
          if (dr.error) errors++;
          else dataRequests++;
          const dataRequest = dr.request
            ? { type: dr.request.request_type, label: DSR_TYPE_LABEL[dr.request.request_type], received_at: dr.request.received_at, name: dr.request.name }
            : null;
          return { row: i + 2, lead: null, dataRequest, warnings: [] as string[], error: dr.error, duplicateOf: null };
        }
        const { lead, warnings, error } = rowToLead(row, headers, mapping, format);
        if (error) errors++;
        const dup = lead ? findDup(idx, lead) : null;
        if (dup) duplicates++;
        if (lead && !dup) remember(idx, -1 - i, lead);
        return { row: i + 2, lead, dataRequest: null, warnings, error, duplicateOf: dup && dup.id > 0 ? dup : dup ? { id: 0, business_name: 'an earlier row in this file' } : null };
      });
      const fields = format === 'netlify' ? IMPORT_FIELDS : IMPORT_FIELDS.filter((f) => f !== 'request_type');
      return { format, headers, mapping, fields, total: rows.length, errors, duplicates, dataRequests, rows: preview.slice(0, 50) };
    },
    { bodyLimit: 2_500_000 }
  );

  r.post(
    '/api/leads/import',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const { headers, rows, format, mapping, duplicates } = parseImportBody(ctx.body, true);
      const result = tx(app.db, () => {
        const idx = buildDupIndex(app);
        let created = 0;
        let updated = 0;
        let skipped = 0;
        let consentRecords = 0;
        const errors: Array<{ row: number; message: string }> = [];
        const requests: DataRequest[] = [];
        const label = FORMAT_LABEL[format];
        rows.forEach((row, i) => {
          const dr = dataRequestRow(app, row, headers, mapping, format);
          if (dr) {
            if (dr.request) requests.push(dr.request);
            else {
              errors.push({ row: i + 2, message: dr.error });
              skipped++;
            }
            return;
          }
          const { lead, error } = rowToLead(row, headers, mapping, format);
          if (!lead) {
            errors.push({ row: i + 2, message: error });
            skipped++;
            return;
          }
          const dup = findDup(idx, lead);
          const now = isoNow(app);
          if (dup && duplicates !== 'create') {
            if (duplicates === 'update') {
              const ex = getLead(app, dup.id);
              const pick = <K extends keyof ImportedLead>(k: K) => (lead[k] !== '' && lead[k] !== null ? lead[k] : ex[k as keyof LeadRow]);
              run(
                app.db,
                `UPDATE leads SET business_name = ?, contact_name = ?, phone = ?, email = ?, city = ?, industry = ?, website = ?, instagram = ?,
                 follow_up_date = ?, notes = ?, consent_service = COALESCE(?, consent_service),
                 consent_marketing = CASE WHEN marketing_withdrawn_at IS NOT NULL AND ? <= marketing_withdrawn_at THEN consent_marketing ELSE COALESCE(?, consent_marketing) END,
                 notice_version = ?, submitted_at = ?, source_page = ?, form_name = ?, tags = ?, source_ref = ?, website_score = ?,
                 whatsapp_opt_in_at = ?, do_not_contact = MAX(do_not_contact, ?), updated_at = ? WHERE id = ?`,
                pick('business_name') as string, pick('contact_name') as string, pick('phone') as string, pick('email') as string, pick('city') as string,
                pick('industry') as string, pick('website') as string, pick('instagram') as string,
                lead.do_not_contact || ex.do_not_contact ? null : (pick('follow_up_date') as string | null),
                lead.notes ? (ex.notes ? `${ex.notes}\n\n${lead.notes}` : lead.notes).slice(0, 2000) : ex.notes,
                lead.consent_service, lead.submitted_at, lead.consent_marketing, pick('notice_version') as string, pick('submitted_at') as string,
                pick('source_page') as string, pick('form_name') as string, normTags([ex.tags, lead.tags].filter(Boolean).join(',')),
                pick('source_ref') as string, pick('website_score') as number | null, pick('whatsapp_opt_in_at') as string | null,
                lead.do_not_contact ? 1 : 0, now, dup.id
              );
              logActivity(app, { leadId: dup.id, kind: 'import', summary: `Updated from ${label}` });
              updated++;
            } else skipped++;
            consentRecords += insertConsents(app, dup.id, lead);
            return;
          }
          const id = run(
            app.db,
            `INSERT INTO leads (business_name, contact_name, phone, email, city, industry, website, instagram, source, status, follow_up_date, notes,
             consent_service, consent_marketing, notice_version, submitted_at, source_page, form_name, priority, tags, source_ref, website_score,
             whatsapp_opt_in_at, do_not_contact, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            lead.business_name, lead.contact_name, lead.phone, lead.email, lead.city, lead.industry, lead.website, lead.instagram, lead.source, lead.status,
            lead.follow_up_date, lead.notes, lead.consent_service, lead.consent_marketing, lead.notice_version, lead.submitted_at, lead.source_page,
            lead.form_name, lead.priority, lead.tags, lead.source_ref, lead.website_score, lead.whatsapp_opt_in_at, lead.do_not_contact, now, now
          ).lastInsertRowid;
          logActivity(app, { leadId: id, kind: 'import', summary: `Imported from ${label}` });
          consentRecords += insertConsents(app, id, lead);
          const withdrawnAt = lead.consent_marketing ? withdrawalFor(app, lead) : null;
          if (withdrawnAt) {
            run(app.db, 'UPDATE leads SET consent_marketing = 0, marketing_withdrawn_at = ? WHERE id = ?', withdrawnAt, id);
            logActivity(app, { leadId: id, kind: 'consent', summary: `Marketing consent withdrawn (website data request, ${withdrawnAt.slice(0, 10)})` });
          }
          remember(idx, id, lead);
          created++;
        });
        // Data requests last, so a withdrawal also reaches leads created from this same file.
        let dataRequests = 0;
        let dataRequestsKnown = 0;
        const withdrawn = { leads: 0, clients: 0 };
        for (const req of requests) {
          const logged = logDataRequest(app, req);
          if (logged.inserted) dataRequests++;
          else dataRequestsKnown++;
          withdrawn.leads += logged.withdrawnLeads;
          withdrawn.clients += logged.withdrawnClients;
        }
        audit(app.db, isoNow(app), {
          actor: me,
          action: 'leads_import',
          targetType: 'leads',
          details: { format, created, updated, skipped, count: rows.length, mode: duplicates, rows: consentRecords }
        });
        if (dataRequests) {
          audit(app.db, isoNow(app), {
            actor: me,
            action: 'data_requests_import',
            targetType: 'dsr_requests',
            details: { count: dataRequests, leads: withdrawn.leads, clients: withdrawn.clients }
          });
        }
        return { created, updated, skipped, consentRecords, dataRequests, dataRequestsKnown, consentWithdrawn: withdrawn, errors };
      });
      return { format, ...result };
    },
    { bodyLimit: 2_500_000 }
  );

  r.post('/api/leads/export', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const body = (ctx.body && typeof ctx.body === 'object' ? ctx.body : {}) as Record<string, unknown>;
    const includeContact = body.includeContact === true;
    const leads = queryLeads(app, filtersFrom(body), 10000);
    const header = [...GENERIC_COLUMNS, 'lost_reason', 'last_contacted_at', 'contact_count', 'created_at'];
    const rows: unknown[][] = [header];
    for (const l of leads) {
      rows.push(
        header.map((c) => {
          if (!includeContact && (c === 'phone' || c === 'email')) return '';
          if (c === 'do_not_contact') return l.do_not_contact ? 'yes' : '';
          return (l as unknown as Record<string, unknown>)[c] ?? '';
        })
      );
    }
    audit(app.db, isoNow(app), { actor: me, action: 'leads_export', targetType: 'leads', details: { count: leads.length, fields: includeContact ? ['phone', 'email'] : [] } });
    return rawReply(toCsv(rows), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="leads-${today(app)}.csv"` });
  });
}
