// Working through a data request (Compliance centre): find the matching leads and clients (same phone or
// email, see matches() in dsr.ts), the access export, corrections, erasure with an exact preview, and the
// per-request action log (DATA-MAP DSR-10). Erasure keeps what the law or a contract needs (invoices for
// the tax period, quotes, projects, proposals) and clears the personal details around them instead.
import { all, one, run } from './db.ts';
import type { AppContext } from './router.ts';
import { notFound } from './errors.ts';
import { addDays, isoNow, localDate, logActivity } from './util.ts';
import { matches } from './dsr.ts';
import { loadBusiness } from './business-file.ts';
import { DSR_TYPE_LABEL } from '../shared/compliance.ts';
import type { DsrChannel, DsrStatus, DsrType } from '../shared/compliance.ts';

export interface DsrRow {
  id: number;
  request_type: DsrType;
  received_at: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  form_name: string;
  source_page: string;
  notice_version: string;
  status: DsrStatus;
  matched_leads: number;
  matched_clients: number;
  resolution: string;
  resolved_at: string | null;
  imported_at: string;
  channel: DsrChannel;
  verified_at: string | null;
  verification_method: string;
  scrubbed_at: string | null;
}

export function getRequest(app: AppContext, id: number): DsrRow {
  const r = one<DsrRow>(app.db, 'SELECT * FROM dsr_requests WHERE id = ?', id);
  if (!r) throw notFound('Data request not found.');
  return r;
}

/** Days allowed to answer (business.grievance.resolveWithinDays, 30 by default). */
export function responseDays(app: AppContext): number {
  const n = Number(loadBusiness(app.config.businessJsonPath).grievance?.resolveWithinDays);
  return Number.isInteger(n) && n > 0 && n <= 90 ? n : 30;
}

/** The local date the answer is due: received date + response days. */
export function dueOn(receivedAt: string, days: number): string {
  const d = new Date(receivedAt);
  const local = Number.isNaN(d.getTime()) ? receivedAt.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return addDays(local, days);
}

export function logDsrAction(app: AppContext, dsrId: number, action: string, summary: string, actorId: number | null): void {
  run(app.db, 'INSERT INTO dsr_actions (dsr_id, at, action, summary, actor_id) VALUES (?, ?, ?, ?, ?)', dsrId, isoNow(app), action, summary.slice(0, 500), actorId);
}

export interface MatchedLead {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  status: string;
  client_id: number | null;
  created_at: string;
}
export interface MatchedClient {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  stage: string;
  quotes: number;
  invoices: number;
  projects: number;
  proposals: number;
}

export function findMatches(app: AppContext, r: { phone: string; email: string }): { leads: MatchedLead[]; clients: MatchedClient[] } {
  if (!r.phone && !r.email) return { leads: [], clients: [] };
  const leads = matches(all<MatchedLead>(app.db, 'SELECT id, business_name, contact_name, phone, email, status, client_id, created_at FROM leads ORDER BY id'), r);
  const clients = matches(
    all<MatchedClient>(
      app.db,
      `SELECT c.id, c.business_name, c.contact_name, c.phone, c.email, c.stage,
        (SELECT COUNT(*) FROM quotes q WHERE q.client_id = c.id) AS quotes,
        (SELECT COUNT(*) FROM invoices i WHERE i.client_id = c.id) AS invoices,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id) AS projects,
        (SELECT COUNT(*) FROM proposals x WHERE x.client_id = c.id) AS proposals
       FROM clients c ORDER BY c.id`
    ),
    r
  );
  return { leads, clients };
}

const label = (x: { business_name: string; contact_name: string }) => (x.contact_name ? `${x.business_name} (${x.contact_name})` : x.business_name);

/** Timeline kinds that record business documents, kept with a client kept for tax or contract reasons. */
const KEEP_KINDS = ['quote', 'invoice', 'payment', 'deposit', 'project', 'milestone', 'task', 'stage', 'proposal', 'agreement'];
const KEEP_SQL = KEEP_KINDS.map((k) => `'${k}'`).join(', ');
const CLEAR_FIELDS = ['contact_name', 'phone', 'email', 'notes', 'website', 'instagram'] as const;

export interface ErasurePlan {
  leads: Array<{ id: number; label: string; timeline: number }>;
  clients: Array<{ id: number; label: string; timeline: number }>;
  restricted: Array<{ id: number; label: string; timeline: number; fields: string[]; reason: string }>;
  kept: Array<{ what: string; count: number; reason: string }>;
}

/** Exactly what an erasure would delete, clear and keep. */
export function erasurePlan(app: AppContext, r: { phone: string; email: string }): ErasurePlan {
  const m = findMatches(app, r);
  const plan: ErasurePlan = { leads: [], clients: [], restricted: [], kept: [] };
  for (const l of m.leads) {
    const n = one<{ n: number }>(app.db, 'SELECT COUNT(*) AS n FROM activities WHERE lead_id = ? AND client_id IS NULL', l.id)?.n ?? 0;
    plan.leads.push({ id: l.id, label: label(l), timeline: n });
  }
  let invoices = 0;
  let records = 0;
  for (const c of m.clients) {
    const linked = c.quotes + c.invoices + c.projects + c.proposals;
    if (!linked) {
      const n = one<{ n: number }>(app.db, 'SELECT COUNT(*) AS n FROM activities WHERE client_id = ?', c.id)?.n ?? 0;
      plan.clients.push({ id: c.id, label: label(c), timeline: n });
      continue;
    }
    const row = one<Record<string, string>>(app.db, `SELECT ${CLEAR_FIELDS.join(', ')} FROM clients WHERE id = ?`, c.id) ?? {};
    const fields = CLEAR_FIELDS.filter((f) => !!row[f]);
    const n = one<{ n: number }>(app.db, `SELECT COUNT(*) AS n FROM activities WHERE client_id = ? AND kind NOT IN (${KEEP_SQL})`, c.id)?.n ?? 0;
    const why = [c.invoices ? `${c.invoices} invoice${c.invoices === 1 ? '' : 's'}` : '', c.quotes ? `${c.quotes} quote${c.quotes === 1 ? '' : 's'}` : '', c.projects ? `${c.projects} project${c.projects === 1 ? '' : 's'}` : '', c.proposals ? `${c.proposals} proposal${c.proposals === 1 ? '' : 's'}` : ''].filter(Boolean);
    plan.restricted.push({ id: c.id, label: label(c), timeline: n, fields, reason: `Has ${why.join(', ')}: the business record stays for tax and contract reasons.` });
    invoices += c.invoices;
    records += c.quotes + c.projects + c.proposals;
  }
  if (invoices) plan.kept.push({ what: 'Invoices and payments', count: invoices, reason: 'Tax records, kept for the tax period (RT-INV; your CA confirms how long). Issued invoices keep the bill-to details printed on them.' });
  if (records) plan.kept.push({ what: 'Quotes, projects and proposals', count: records, reason: 'Contract records (RT-QUO, RT-PRJ), kept with the business record.' });
  const leadIds = m.leads.map((l) => l.id);
  const consents = leadIds.length ? (one<{ n: number }>(app.db, `SELECT COUNT(*) AS n FROM consent_records WHERE lead_id IN (${leadIds.map(() => '?').join(', ')})`, ...leadIds)?.n ?? 0) : 0;
  if (consents) plan.kept.push({ what: 'Consent records', count: consents, reason: 'Proof of consent with a hashed identifier only, no name or contact (RT-CON).' });
  plan.kept.push({ what: 'This request', count: 1, reason: 'Kept to show the request was handled (RT-DSR); the details are scrubbed 12 months after closing.' });
  return plan;
}

export function planSummary(p: ErasurePlan): { leads: number; clients: number; restricted: number; timeline: number } {
  const timeline = [...p.leads, ...p.clients, ...p.restricted].reduce((s, x) => s + x.timeline, 0);
  return { leads: p.leads.length, clients: p.clients.length, restricted: p.restricted.length, timeline };
}

/** The ids and counts that the confirm token is bound to. */
export function planKey(p: ErasurePlan): unknown {
  return { l: p.leads.map((x) => [x.id, x.timeline]), c: p.clients.map((x) => [x.id, x.timeline]), r: p.restricted.map((x) => [x.id, x.timeline, x.fields]) };
}

/** Runs an erasure plan inside the caller's transaction. */
export function runErasure(app: AppContext, dsrId: number, p: ErasurePlan): void {
  const now = isoNow(app);
  for (const l of p.leads) {
    run(app.db, 'UPDATE activities SET lead_id = NULL WHERE lead_id = ? AND client_id IS NOT NULL', l.id);
    run(app.db, 'DELETE FROM activities WHERE lead_id = ?', l.id);
    run(app.db, 'DELETE FROM leads WHERE id = ?', l.id);
  }
  for (const c of p.clients) run(app.db, 'DELETE FROM clients WHERE id = ?', c.id);
  for (const c of p.restricted) {
    run(
      app.db,
      `UPDATE clients SET contact_name = '', phone = '', email = '', notes = '', website = '', instagram = '', follow_up_date = NULL, whatsapp_opt_in_at = NULL,
       do_not_contact = 1, consent_marketing = 0, marketing_withdrawn_at = COALESCE(marketing_withdrawn_at, ?), updated_at = ? WHERE id = ?`,
      now, now, c.id
    );
    run(app.db, `DELETE FROM activities WHERE client_id = ? AND kind NOT IN (${KEEP_SQL})`, c.id);
    // Generated websites hold contact details and photos and are not tax records: remove them.
    run(app.db, 'DELETE FROM sites WHERE client_id = ?', c.id);
    logActivity(app, { clientId: c.id, kind: 'status', summary: `Personal details erased (data request #${dsrId}); business record kept for tax and contract reasons` });
  }
}

/** Everything Studio holds about the requester, as one JSON document (DPDP s.11 access). */
export function accessExport(app: AppContext, r: DsrRow): Record<string, unknown> {
  const m = findMatches(app, r);
  const b = loadBusiness(app.config.businessJsonPath);
  const leadIds = m.leads.map((l) => l.id);
  const clientIds = m.clients.map((c) => c.id);
  const inList = (ids: number[]) => ids.map(() => '?').join(', ') || 'NULL';
  const leads = leadIds.length ? all(app.db, `SELECT * FROM leads WHERE id IN (${inList(leadIds)})`, ...leadIds) : [];
  const clients = clientIds.length ? all(app.db, `SELECT * FROM clients WHERE id IN (${inList(clientIds)})`, ...clientIds) : [];
  const timeline = all(
    app.db,
    `SELECT at, kind, summary, channel, outcome FROM activities WHERE lead_id IN (${inList(leadIds)}) OR client_id IN (${inList(clientIds)}) ORDER BY at`,
    ...leadIds,
    ...clientIds
  );
  const consents = leadIds.length ? all(app.db, `SELECT given_at, purpose, notice_version, channel, form_name, source_page FROM consent_records WHERE lead_id IN (${inList(leadIds)}) ORDER BY given_at`, ...leadIds) : [];
  const docs = (sql: string) => (clientIds.length ? all(app.db, sql.replace('?LIST', inList(clientIds)), ...clientIds) : []);
  return {
    generated_at: isoNow(app),
    request: { id: r.id, type: DSR_TYPE_LABEL[r.request_type], received_at: r.received_at },
    controller: { name: b.legal.tradeName || b.brand.name, grievance_officer: b.grievance.officerName, email: b.grievance.email, phone: b.contact.phoneDisplay },
    purposes: ['Replying to your enquiry and preparing an audit or quote', 'Running the project and billing (if you became a client)', 'Marketing only if you agreed to it'],
    leads,
    clients,
    timeline,
    consent_records: consents,
    quotes: docs('SELECT number, status, title, issue_date, total AS total_paise FROM quotes WHERE client_id IN (?LIST)'),
    invoices: docs('SELECT number, kind, status, issue_date, total AS total_paise, amount_paid AS paid_paise FROM invoices WHERE client_id IN (?LIST)'),
    projects: docs('SELECT name, type, status, start_date, due_date FROM projects WHERE client_id IN (?LIST)'),
    proposals: docs('SELECT number, status, created_at, accepted_on FROM proposals WHERE client_id IN (?LIST)'),
    other_places: [
      'Netlify Forms (Netlify, Inc., USA): your website form submission, if you used the form.',
      'Gmail (Google LLC): emails between you and us.',
      'WhatsApp (Meta): chats between you and us.',
      "The owner's phone: call log and saved contact."
    ]
  };
}

/** The 30-day clock for one request: due date and whole days left (negative when overdue). */
export function requestClock(app: AppContext, r: { received_at: string }): { due_on: string; days_left: number } {
  const due = dueOn(r.received_at, responseDays(app));
  const t = localDate(app.now());
  return { due_on: due, days_left: Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${t}T00:00:00Z`)) / 86_400_000) };
}
