// Data requests (DPDP / SPDI rights) that arrive through the website's data-request form. The Netlify Forms
// export mixes them with enquiries (column "form" = "data-request"); they are logged in dsr_requests, never
// turned into leads. A withdraw-consent request also withdraws marketing consent on every lead and client
// with the same phone or email, on their timelines. Wave 2's compliance centre lists and resolves them.
import { createHash } from 'node:crypto';
import { all, run } from './db.ts';
import type { AppContext } from './router.ts';
import { isoNow, logActivity, phoneKey } from './util.ts';
import { EMAIL_RE } from '../shared/constants.ts';

export const DSR_TYPES = ['access', 'correction', 'erasure', 'withdraw-consent', 'nominate', 'grievance'] as const;
export type DsrType = (typeof DSR_TYPES)[number];
export const DSR_TYPE_LABEL: Record<DsrType, string> = {
  access: 'Access to data',
  correction: 'Correction',
  erasure: 'Erasure',
  'withdraw-consent': 'Withdraw consent',
  nominate: 'Nominate someone',
  grievance: 'Grievance'
};

export interface DataRequest {
  request_type: DsrType;
  received_at: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  form_name: string;
  source_page: string;
  notice_version: string;
}

/** "data-request", "data_request", "Data Request" -> true. */
export function isDataRequestForm(form: string): boolean {
  return form.trim().toLowerCase().replace(/[\s_]+/g, '-') === 'data-request';
}

/** Normalises a request_type cell ("Withdraw consent", "withdraw_consent" -> "withdraw-consent"). */
export function matchDsrType(raw: string): DsrType | null {
  const s = raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return (DSR_TYPES as readonly string[]).includes(s) ? (s as DsrType) : null;
}

const clean = (s: string, n: number) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, n);

/** Builds a data request from already-extracted cells. Returns an error message for unusable rows. */
export interface DataRequestCells {
  type: string;
  received_at: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  form_name: string;
  source_page: string;
  notice_version: string;
}

export function toDataRequest(cells: DataRequestCells, nowIso: string): { request: DataRequest | null; error: string } {
  const type = matchDsrType(cells.type);
  if (!type) return { request: null, error: `Unknown data request type "${clean(cells.type, 40)}".` };
  const email = clean(cells.email, 254).toLowerCase();
  const phone = clean(cells.phone, 20);
  const name = clean(cells.name.replace(/\s*[\r\n]+\s*/g, ' '), 100);
  if (!name && !email && !phone) return { request: null, error: 'Data request without a name, email or phone.' };
  return {
    request: {
      request_type: type,
      received_at: clean(cells.received_at, 40) || nowIso,
      name,
      phone: /^\+?[0-9 ()-]{7,20}$/.test(phone) ? phone : '',
      email: EMAIL_RE.test(email) ? email : '',
      message: clean(cells.message, 2000),
      form_name: clean(cells.form_name, 60),
      source_page: clean(cells.source_page, 300),
      notice_version: clean(cells.notice_version, 40)
    },
    error: ''
  };
}

function subjectHash(r: DataRequest): string {
  const key = r.email || phoneKey(r.phone) || `${r.name}\n${r.message}`;
  return createHash('sha256').update(key.toLowerCase()).digest('hex');
}

interface Match {
  id: number;
  phone: string;
  email: string;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
}

function matches(rows: Match[], r: DataRequest): Match[] {
  const pk = phoneKey(r.phone);
  return rows.filter((x) => (pk.length >= 7 && phoneKey(x.phone) === pk) || (!!r.email && x.email.toLowerCase() === r.email));
}

export interface LoggedRequest {
  inserted: boolean;
  withdrawnLeads: number;
  withdrawnClients: number;
}

/**
 * Logs one request (inside the caller's transaction). Re-imports are ignored. For withdraw-consent, sets
 * marketing consent to withdrawn on matching leads and clients and notes it on their timelines.
 */
export function logDataRequest(app: AppContext, r: DataRequest): LoggedRequest {
  const now = isoNow(app);
  const leads = matches(all<Match>(app.db, 'SELECT id, phone, email, consent_marketing, marketing_withdrawn_at FROM leads'), r);
  const clients = matches(all<Match>(app.db, 'SELECT id, phone, email, consent_marketing, marketing_withdrawn_at FROM clients'), r);
  const inserted =
    run(
      app.db,
      `INSERT OR IGNORE INTO dsr_requests (request_type, received_at, name, phone, email, message, form_name, source_page, notice_version, subject_hash,
        matched_leads, matched_clients, imported_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.request_type, r.received_at, r.name, r.phone, r.email, r.message, r.form_name, r.source_page, r.notice_version, subjectHash(r),
      leads.length, clients.length, now
    ).changes > 0;
  const out: LoggedRequest = { inserted, withdrawnLeads: 0, withdrawnClients: 0 };
  if (!inserted || r.request_type !== 'withdraw-consent') return out;
  const day = r.received_at.slice(0, 10);
  const summary = `Marketing consent withdrawn (website data request, ${day})`;
  for (const l of leads) {
    if (l.marketing_withdrawn_at) continue;
    run(app.db, 'UPDATE leads SET consent_marketing = 0, marketing_withdrawn_at = ?, updated_at = ? WHERE id = ?', r.received_at, now, l.id);
    logActivity(app, { leadId: l.id, kind: 'consent', summary });
    out.withdrawnLeads++;
  }
  for (const c of clients) {
    if (c.marketing_withdrawn_at) continue;
    run(app.db, 'UPDATE clients SET consent_marketing = 0, marketing_withdrawn_at = ?, updated_at = ? WHERE id = ?', r.received_at, now, c.id);
    logActivity(app, { clientId: c.id, kind: 'consent', summary });
    out.withdrawnClients++;
  }
  return out;
}
