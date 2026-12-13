// Retention rules from docs/DATA-MAP.md §4 (periods are the owner's to confirm; changeable here). A dry run
// lists exactly what each rule would remove; the purge recomputes the same plan, checks the confirm token
// and removes it. Invoices, payments, accepted quotes, projects, accepted proposals and agreements and the
// audit log are never purged here (tax and contract records). Run logs hold counts only.
import { all, run } from './db.ts';
import type { AppContext } from './router.ts';
import { getSetting, isoNow, localDate, setSetting } from './util.ts';
import type { RetentionRuleId } from '../shared/compliance.ts';

export interface RuleDef {
  id: RetentionRuleId;
  code: string;
  label: string;
  /** What happens to a matching record. */
  action: 'delete' | 'scrub';
  defaultMonths: number;
  min: number;
  max: number;
  explain: (months: number) => string;
}

export const RULES: RuleDef[] = [
  { id: 'cold_leads', code: 'RT-LEAD', label: 'Cold leads never converted', action: 'delete', defaultMonths: 6, min: 1, max: 36, explain: (m) => `Leads that never became clients, never replied and did not come from the website form, with no activity for ${m} months.` },
  { id: 'enquiries', code: 'RT-ENQ', label: 'Enquiries that did not become clients', action: 'delete', defaultMonths: 12, min: 6, max: 36, explain: (m) => `Website enquiries and leads who replied but never became clients, ${m} months after their last message or contact.` },
  { id: 'quotes', code: 'RT-QUO', label: 'Quotes not accepted', action: 'delete', defaultMonths: 12, min: 6, max: 60, explain: (m) => `Draft, sent, declined or expired quotes without invoices, ${m} months after the quote date.` },
  { id: 'proposals', code: 'RT-QUO', label: 'Proposals not accepted', action: 'delete', defaultMonths: 12, min: 6, max: 60, explain: (m) => `Draft, sent or declined proposals (and their draft agreements), ${m} months after they were created.` },
  { id: 'clients', code: 'RT-CLI', label: 'Clients with no work or billing', action: 'delete', defaultMonths: 24, min: 12, max: 60, explain: (m) => `Clients at Lead, Audit sent or Lost with no quotes, invoices, projects or proposals and no activity for ${m} months.` },
  { id: 'dsr_scrub', code: 'RT-DSR', label: 'Closed rights requests: remove contact details', action: 'scrub', defaultMonths: 12, min: 6, max: 36, explain: (m) => `Name, phone, email and message cleared ${m} months after the request was closed; type, dates and outcome stay.` },
  { id: 'dsr_delete', code: 'RT-DSR', label: 'Closed rights requests: delete', action: 'delete', defaultMonths: 36, min: 12, max: 84, explain: (m) => `The remaining request record deleted ${m} months after it was closed.` },
  { id: 'consent_records', code: 'RT-CON', label: 'Consent records of erased people', action: 'delete', defaultMonths: 48, min: 36, max: 120, explain: (m) => `Hashed consent evidence whose lead no longer exists, ${m} months after the consent was given.` },
  { id: 'breaches', code: 'RT-BRE', label: 'Closed breach records', action: 'delete', defaultMonths: 60, min: 36, max: 120, explain: (m) => `Breach log entries ${m} months after they were closed.` }
];

const SETTING = 'compliance.retention_months';

export function ruleMonths(app: AppContext): Record<RetentionRuleId, number> {
  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(getSetting(app.db, SETTING) ?? '{}') as Record<string, unknown>;
  } catch {
    saved = {};
  }
  const out = {} as Record<RetentionRuleId, number>;
  for (const r of RULES) {
    const n = saved[r.id];
    out[r.id] = typeof n === 'number' && Number.isInteger(n) && n >= r.min && n <= r.max ? n : r.defaultMonths;
  }
  return out;
}

export function saveRuleMonths(app: AppContext, months: Record<RetentionRuleId, number>): void {
  setSetting(app.db, SETTING, JSON.stringify(months), isoNow(app));
}

/** The moment N calendar months before now, as an ISO string. */
export function monthsAgo(nowMs: number, months: number): string {
  const d = new Date(nowMs);
  d.setMonth(d.getMonth() - months);
  return d.toISOString();
}

interface Hit {
  id: number;
  label: string;
}

const ENGAGED = "SELECT 1 FROM activities a WHERE a.lead_id = l.id AND a.outcome IN ('replied', 'interested', 'meeting_booked')";
const LAST_ENGAGED = "(SELECT MAX(a.at) FROM activities a WHERE a.lead_id = l.id AND a.outcome IN ('replied', 'interested', 'meeting_booked'))";
const leadLabel = "CASE WHEN l.contact_name <> '' THEN l.business_name || ' (' || l.contact_name || ')' ELSE l.business_name END";

function find(app: AppContext, id: RetentionRuleId, cutoff: string): Hit[] {
  const db = app.db;
  const cutoffDay = localDate(Date.parse(cutoff));
  switch (id) {
    case 'cold_leads':
      return all<Hit>(
        db,
        `SELECT l.id, ${leadLabel} AS label FROM leads l
         WHERE l.client_id IS NULL AND l.status <> 'won' AND l.source <> 'website_form' AND l.form_name = '' AND NOT EXISTS (${ENGAGED})
           AND MAX(l.created_at, COALESCE(l.last_contacted_at, '')) < ? ORDER BY l.id`,
        cutoff
      );
    case 'enquiries':
      return all<Hit>(
        db,
        `SELECT l.id, ${leadLabel} AS label FROM leads l
         WHERE l.client_id IS NULL AND l.status <> 'won' AND (l.source = 'website_form' OR l.form_name <> '' OR EXISTS (${ENGAGED}))
           AND MAX(l.created_at, l.submitted_at, COALESCE(l.last_contacted_at, ''), COALESCE(${LAST_ENGAGED}, '')) < ? ORDER BY l.id`,
        cutoff
      );
    case 'quotes':
      return all<Hit>(
        db,
        `SELECT q.id, q.number || ' · ' || c.business_name AS label FROM quotes q JOIN clients c ON c.id = q.client_id
         WHERE q.status <> 'accepted' AND q.issue_date < ? AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.quote_id = q.id) ORDER BY q.id`,
        cutoffDay
      );
    case 'proposals':
      return all<Hit>(
        db,
        `SELECT p.id, p.number || ' · ' || c.business_name AS label FROM proposals p JOIN clients c ON c.id = p.client_id
         WHERE p.status <> 'accepted' AND p.created_at < ? AND NOT EXISTS (SELECT 1 FROM agreements g WHERE g.proposal_id = p.id AND g.accepted_snapshot IS NOT NULL)
         ORDER BY p.id`,
        cutoff
      );
    case 'clients':
      return all<Hit>(
        db,
        `SELECT c.id, c.business_name AS label FROM clients c
         WHERE c.stage IN ('lead', 'audit_sent', 'lost') AND c.updated_at < ?
           AND NOT EXISTS (SELECT 1 FROM quotes q WHERE q.client_id = c.id) AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.client_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.client_id = c.id) AND NOT EXISTS (SELECT 1 FROM proposals x WHERE x.client_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM activities a WHERE a.client_id = c.id AND a.at >= ?) ORDER BY c.id`,
        cutoff,
        cutoff
      );
    case 'dsr_scrub':
      return all<Hit>(
        db,
        "SELECT id, 'Request #' || id AS label FROM dsr_requests WHERE status IN ('done', 'rejected') AND resolved_at IS NOT NULL AND resolved_at < ? AND scrubbed_at IS NULL ORDER BY id",
        cutoff
      );
    case 'dsr_delete':
      return all<Hit>(db, "SELECT id, 'Request #' || id AS label FROM dsr_requests WHERE status IN ('done', 'rejected') AND resolved_at IS NOT NULL AND resolved_at < ? ORDER BY id", cutoff);
    case 'consent_records':
      return all<Hit>(
        db,
        `SELECT r.id, 'Consent record #' || r.id AS label FROM consent_records r
         WHERE (r.lead_id IS NULL OR NOT EXISTS (SELECT 1 FROM leads l WHERE l.id = r.lead_id)) AND r.given_at < ? ORDER BY r.id`,
        cutoff
      );
    case 'breaches':
      return all<Hit>(db, "SELECT id, 'Incident #' || id || ': ' || title AS label FROM breaches WHERE status = 'closed' AND closed_at IS NOT NULL AND closed_at < ? ORDER BY id", cutoff);
  }
}

export interface PlanRule {
  id: RetentionRuleId;
  code: string;
  label: string;
  explain: string;
  action: 'delete' | 'scrub';
  months: number;
  min: number;
  max: number;
  cutoff: string;
  count: number;
  ids: number[];
  sample: string[];
}

export interface RetentionPlan {
  rules: PlanRule[];
  kept: Array<{ what: string; count: number; reason: string }>;
  total: number;
}

export function retentionPlan(app: AppContext): RetentionPlan {
  const months = ruleMonths(app);
  const now = app.now();
  const rules = RULES.map((r): PlanRule => {
    const cutoff = monthsAgo(now, months[r.id]);
    const hits = find(app, r.id, cutoff);
    return { id: r.id, code: r.code, label: r.label, explain: r.explain(months[r.id]), action: r.action, months: months[r.id], min: r.min, max: r.max, cutoff, count: hits.length, ids: hits.map((h) => h.id), sample: hits.slice(0, 25).map((h) => h.label) };
  });
  // A request deleted by dsr_delete needs no scrub first.
  const scrub = rules.find((r) => r.id === 'dsr_scrub');
  const del = new Set(rules.find((r) => r.id === 'dsr_delete')?.ids ?? []);
  if (scrub && del.size) {
    scrub.ids = scrub.ids.filter((id) => !del.has(id));
    scrub.count = scrub.ids.length;
    scrub.sample = scrub.ids.slice(0, 25).map((id) => `Request #${id}`);
  }
  const count = (sql: string) => all<{ n: number }>(app.db, sql)[0]?.n ?? 0;
  const kept = [
    { what: 'Invoices and payments', count: count('SELECT COUNT(*) AS n FROM invoices'), reason: 'Tax records: kept for the tax period (placeholder 8 years after the financial year ends; your CA confirms, RT-INV). Never purged here.' },
    { what: 'Accepted quotes and projects', count: count("SELECT (SELECT COUNT(*) FROM quotes WHERE status = 'accepted') + (SELECT COUNT(*) FROM projects) AS n"), reason: 'Contract records (RT-PRJ: 3 years after the project closes). Review by hand.' },
    { what: 'Accepted proposals and agreements', count: count("SELECT COUNT(*) AS n FROM agreements WHERE accepted_snapshot IS NOT NULL"), reason: 'Signed contract evidence (RT-PRJ).' },
    { what: 'Audit log entries', count: count('SELECT COUNT(*) AS n FROM audit_log'), reason: 'Append-only security record (RT-AUD); the database refuses deletes.' }
  ];
  return { rules, kept, total: rules.reduce((s, r) => s + r.count, 0) };
}

export function retentionKey(p: RetentionPlan): unknown {
  return p.rules.map((r) => [r.id, r.months, r.ids]);
}

export function countsOf(p: RetentionPlan): Record<string, number> {
  return Object.fromEntries(p.rules.map((r) => [r.id, r.count]));
}

const inList = (ids: number[]) => ids.map(() => '?').join(', ');

/** Removes everything in the plan (inside the caller's transaction). */
export function runPurge(app: AppContext, p: RetentionPlan): void {
  const db = app.db;
  const now = isoNow(app);
  for (const r of p.rules) {
    if (!r.ids.length) continue;
    const ids = r.ids;
    switch (r.id) {
      case 'cold_leads':
      case 'enquiries':
        run(db, `UPDATE activities SET lead_id = NULL WHERE lead_id IN (${inList(ids)}) AND client_id IS NOT NULL`, ...ids);
        run(db, `DELETE FROM activities WHERE lead_id IN (${inList(ids)})`, ...ids);
        run(db, `DELETE FROM leads WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'quotes':
        run(db, `DELETE FROM quotes WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'proposals':
        run(db, `DELETE FROM agreements WHERE proposal_id IN (${inList(ids)}) AND accepted_snapshot IS NULL`, ...ids);
        run(db, `DELETE FROM proposals WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'clients':
        run(db, `DELETE FROM clients WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'dsr_scrub':
        run(db, `UPDATE dsr_requests SET name = '', phone = '', email = '', message = '', scrubbed_at = ? WHERE id IN (${inList(ids)})`, now, ...ids);
        break;
      case 'dsr_delete':
        run(db, `DELETE FROM dsr_requests WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'consent_records':
        run(db, `DELETE FROM consent_records WHERE id IN (${inList(ids)})`, ...ids);
        break;
      case 'breaches':
        run(db, `DELETE FROM breaches WHERE id IN (${inList(ids)})`, ...ids);
        break;
    }
  }
}
