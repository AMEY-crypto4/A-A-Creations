// Consent register (read-only view) built from the consent fields on leads and clients, the website-import
// evidence in consent_records and the withdrawals recorded here (consent_events). One row per person and
// purpose. Recording a withdrawal sets marketing_withdrawn_at (and do_not_contact for "stop all contact")
// on the record and its linked lead or client, notes it on the timeline and appends a consent event.
import { all, one, run } from './db.ts';
import type { AppContext } from './router.ts';
import { notFound } from './errors.ts';
import { isoNow, logActivity } from './util.ts';
import { subjectHash } from './routes/leads.ts';
import { CONSENT_PURPOSE_LABEL, CONSENT_STATUS_LABEL, WITHDRAW_CHANNEL_LABEL } from '../shared/compliance.ts';
import type { ConsentPurpose, ConsentStatus, WithdrawChannel, WithdrawScope } from '../shared/compliance.ts';

export interface ConsentRow {
  key: string;
  subject_type: 'lead' | 'client' | 'erased';
  subject_id: number | null;
  who: string;
  purpose: ConsentPurpose;
  status: ConsentStatus;
  given_at: string | null;
  notice_version: string;
  source: string;
  withdrawn_at: string | null;
  do_not_contact: boolean;
  /** Website consent records (hashed evidence) behind this row. */
  evidence: number;
}

interface LeadC {
  id: number;
  business_name: string;
  contact_name: string;
  consent_service: number | null;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  notice_version: string;
  submitted_at: string;
  source_page: string;
  form_name: string;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
  created_at: string;
}
interface ClientC {
  id: number;
  business_name: string;
  contact_name: string;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
}
interface Evidence {
  lead_id: number | null;
  purpose: 'service_enquiry' | 'marketing';
  given_at: string;
  notice_version: string;
  form_name: string;
  source_page: string;
  subject_hash: string;
}

const who = (x: { business_name: string; contact_name: string }) => (x.contact_name ? `${x.contact_name}, ${x.business_name}` : x.business_name);
const formSource = (form: string, page: string) => [form ? `Website ${form} form` : 'Website form', page].filter(Boolean).join(' · ');

/** Latest do-not-contact or withdrawal event per record, for the withdrawn date of WhatsApp opt-ins. */
function lastEvents(app: AppContext): Map<string, { at: string; channel: string }> {
  const rows = all<{ subject_type: string; subject_id: number; at: string; channel: string }>(
    app.db,
    "SELECT subject_type, subject_id, at, channel FROM consent_events WHERE event = 'do_not_contact' ORDER BY at"
  );
  return new Map(rows.map((r) => [`${r.subject_type}:${r.subject_id}`, { at: r.at, channel: r.channel }]));
}

export function consentRegister(app: AppContext): ConsentRow[] {
  const out: ConsentRow[] = [];
  const evidence = all<Evidence>(app.db, 'SELECT lead_id, purpose, given_at, notice_version, form_name, source_page, subject_hash FROM consent_records ORDER BY given_at');
  const byLead = new Map<string, Evidence[]>();
  for (const e of evidence) {
    const k = `${e.lead_id}:${e.purpose}`;
    byLead.set(k, [...(byLead.get(k) ?? []), e]);
  }
  const events = lastEvents(app);
  const leads = all<LeadC>(
    app.db,
    `SELECT id, business_name, contact_name, consent_service, consent_marketing, marketing_withdrawn_at, notice_version, submitted_at, source_page, form_name,
      whatsapp_opt_in_at, do_not_contact, created_at FROM leads ORDER BY id`
  );
  const leadIds = new Set(leads.map((l) => l.id));
  for (const l of leads) {
    const dnc = !!l.do_not_contact;
    const ev = (p: 'service_enquiry' | 'marketing') => byLead.get(`${l.id}:${p}`) ?? [];
    if (l.consent_service !== null || ev('service_enquiry').length) {
      const e = ev('service_enquiry')[0];
      out.push({
        key: `lead:${l.id}:service_enquiry`, subject_type: 'lead', subject_id: l.id, who: who(l), purpose: 'service_enquiry',
        status: l.consent_service === 0 && !e ? 'not_given' : 'given', given_at: e?.given_at ?? (l.submitted_at || null),
        notice_version: e?.notice_version ?? l.notice_version, source: formSource(l.form_name, l.source_page), withdrawn_at: null, do_not_contact: dnc, evidence: ev('service_enquiry').length
      });
    }
    if (l.consent_marketing !== null || l.marketing_withdrawn_at || ev('marketing').length) {
      const e = ev('marketing')[0];
      const status: ConsentStatus = l.marketing_withdrawn_at ? 'withdrawn' : l.consent_marketing ? 'given' : 'not_given';
      out.push({
        key: `lead:${l.id}:marketing`, subject_type: 'lead', subject_id: l.id, who: who(l), purpose: 'marketing', status,
        given_at: e?.given_at ?? (status === 'not_given' ? null : l.submitted_at || null), notice_version: e?.notice_version ?? l.notice_version,
        source: l.form_name || l.source_page ? formSource(l.form_name, l.source_page) : 'Recorded in Studio', withdrawn_at: l.marketing_withdrawn_at, do_not_contact: dnc, evidence: ev('marketing').length
      });
    }
    if (l.whatsapp_opt_in_at) {
      const e = events.get(`lead:${l.id}`);
      out.push({
        key: `lead:${l.id}:whatsapp`, subject_type: 'lead', subject_id: l.id, who: who(l), purpose: 'whatsapp', status: dnc ? 'withdrawn' : 'given',
        given_at: l.whatsapp_opt_in_at, notice_version: '', source: 'Logged in Studio (contact log or lead form)', withdrawn_at: dnc ? (e?.at ?? null) : null, do_not_contact: dnc, evidence: 0
      });
    }
  }
  const clients = all<ClientC>(app.db, 'SELECT id, business_name, contact_name, consent_marketing, marketing_withdrawn_at, whatsapp_opt_in_at, do_not_contact FROM clients ORDER BY id');
  for (const c of clients) {
    const dnc = !!c.do_not_contact;
    if (c.consent_marketing !== null || c.marketing_withdrawn_at) {
      const status: ConsentStatus = c.marketing_withdrawn_at ? 'withdrawn' : c.consent_marketing ? 'given' : 'not_given';
      out.push({
        key: `client:${c.id}:marketing`, subject_type: 'client', subject_id: c.id, who: who(c), purpose: 'marketing', status, given_at: null, notice_version: '',
        source: 'Carried over from the lead, or recorded in Studio', withdrawn_at: c.marketing_withdrawn_at, do_not_contact: dnc, evidence: 0
      });
    }
    if (c.whatsapp_opt_in_at) {
      const e = events.get(`client:${c.id}`);
      out.push({
        key: `client:${c.id}:whatsapp`, subject_type: 'client', subject_id: c.id, who: who(c), purpose: 'whatsapp', status: dnc ? 'withdrawn' : 'given',
        given_at: c.whatsapp_opt_in_at, notice_version: '', source: 'Logged in Studio', withdrawn_at: dnc ? (e?.at ?? null) : null, do_not_contact: dnc, evidence: 0
      });
    }
  }
  // Evidence that outlived its lead (erased or deleted): shown by hashed reference only.
  for (const e of evidence) {
    if (e.lead_id !== null && leadIds.has(e.lead_id)) continue;
    out.push({
      key: `erased:${e.subject_hash.slice(0, 12)}:${e.purpose}:${e.given_at}`, subject_type: 'erased', subject_id: null, who: `Erased record (ref ${e.subject_hash.slice(0, 8)})`,
      purpose: e.purpose, status: 'given', given_at: e.given_at, notice_version: e.notice_version, source: formSource(e.form_name, e.source_page), withdrawn_at: null, do_not_contact: false, evidence: 1
    });
  }
  return out;
}

export interface RegisterFilter {
  purpose: string;
  status: string;
  subject: string;
  q: string;
}

export function filterRegister(rows: ConsentRow[], f: RegisterFilter): ConsentRow[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.purpose || r.purpose === f.purpose) &&
      (!f.status || r.status === f.status) &&
      (!f.subject || r.subject_type === f.subject) &&
      (!q || r.who.toLowerCase().includes(q) || r.source.toLowerCase().includes(q) || r.notice_version.toLowerCase().includes(q))
  );
}

export const REGISTER_COLUMNS = ['record', 'who', 'purpose', 'status', 'given_at', 'notice_version', 'source', 'withdrawn_at', 'do_not_contact', 'evidence_records'];

export function registerCsvRows(rows: ConsentRow[]): unknown[][] {
  return [
    REGISTER_COLUMNS,
    ...rows.map((r) => [
      r.subject_id ? `${r.subject_type} ${r.subject_id}` : r.subject_type,
      r.who,
      CONSENT_PURPOSE_LABEL[r.purpose],
      CONSENT_STATUS_LABEL[r.status],
      r.given_at ?? '',
      r.notice_version,
      r.source,
      r.withdrawn_at ?? '',
      r.do_not_contact ? 'yes' : '',
      r.evidence
    ])
  ];
}

interface Subject {
  id: number;
  phone: string;
  email: string;
  marketing_withdrawn_at: string | null;
  do_not_contact: number;
}

export interface WithdrawInput {
  subjectType: 'lead' | 'client';
  subjectId: number;
  scope: WithdrawScope;
  channel: WithdrawChannel;
  /** ISO time of the withdrawal (when the person asked). */
  at: string;
  dsrId: number | null;
}

/** Applies a withdrawal to one lead or client and its linked record. Returns how many records changed. */
export function withdrawConsent(app: AppContext, w: WithdrawInput): number {
  const table = w.subjectType === 'lead' ? 'leads' : 'clients';
  const subject = one<Subject & { client_id?: number | null }>(
    app.db,
    `SELECT id, phone, email, marketing_withdrawn_at, do_not_contact${w.subjectType === 'lead' ? ', client_id' : ''} FROM ${table} WHERE id = ?`,
    w.subjectId
  );
  if (!subject) throw notFound(w.subjectType === 'lead' ? 'Lead not found.' : 'Client not found.');
  const targets: Array<{ type: 'lead' | 'client'; row: Subject }> = [{ type: w.subjectType, row: subject }];
  if (w.subjectType === 'lead' && subject.client_id) {
    const c = one<Subject>(app.db, 'SELECT id, phone, email, marketing_withdrawn_at, do_not_contact FROM clients WHERE id = ?', subject.client_id);
    if (c) targets.push({ type: 'client', row: c });
  }
  if (w.subjectType === 'client') {
    for (const l of all<Subject>(app.db, 'SELECT id, phone, email, marketing_withdrawn_at, do_not_contact FROM leads WHERE client_id = ?', w.subjectId)) targets.push({ type: 'lead', row: l });
  }
  const now = isoNow(app);
  const via = WITHDRAW_CHANNEL_LABEL[w.channel];
  let changed = 0;
  for (const t of targets) {
    const tbl = t.type === 'lead' ? 'leads' : 'clients';
    const ref = t.type === 'lead' ? { leadId: t.row.id } : { clientId: t.row.id };
    const hash = subjectHash({ email: t.row.email, phone: t.row.phone })?.hash ?? '';
    let did = false;
    if (!t.row.marketing_withdrawn_at) {
      run(app.db, `UPDATE ${tbl} SET consent_marketing = 0, marketing_withdrawn_at = ?, updated_at = ? WHERE id = ?`, w.at, now, t.row.id);
      run(app.db, 'INSERT INTO consent_events (at, event, channel, subject_type, subject_id, subject_hash, dsr_id, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', w.at, 'marketing_withdrawn', w.channel, t.type, t.row.id, hash, w.dsrId, now);
      logActivity(app, { ...ref, kind: 'consent', summary: `Marketing consent withdrawn (by ${via}, ${w.at.slice(0, 10)})` });
      did = true;
    }
    if (w.scope === 'all' && !t.row.do_not_contact) {
      run(app.db, `UPDATE ${tbl} SET do_not_contact = 1, follow_up_date = NULL, updated_at = ? WHERE id = ?`, now, t.row.id);
      run(app.db, 'INSERT INTO consent_events (at, event, channel, subject_type, subject_id, subject_hash, dsr_id, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', w.at, 'do_not_contact', w.channel, t.type, t.row.id, hash, w.dsrId, now);
      logActivity(app, { ...ref, kind: 'status', summary: `Marked do not contact (asked by ${via})` });
      did = true;
    }
    if (did) changed++;
  }
  return changed;
}
