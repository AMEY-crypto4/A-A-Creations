// Data requests (DPDP / SPDI rights) that arrive through the website's data-request form, or that the owner
// logs from email, WhatsApp or a call (Compliance centre). The Netlify Forms export mixes them with enquiries
// (column "form" = "data-request"); they are logged in dsr_requests, never turned into leads. A
// withdraw-consent request also withdraws marketing consent on every lead and client with the same phone or
// email, on their timelines. server/dsr-workflow.ts works through them (export, correction, erasure, close).
import { createHash } from 'node:crypto';
import { all, run } from './db.ts';
import type { AppContext } from './router.ts';
import { isoNow, logActivity, phoneKey } from './util.ts';
import { EMAIL_RE } from '../shared/constants.ts';
import { DSR_TYPES, DSR_TYPE_LABEL } from '../shared/compliance.ts';
import type { DsrChannel, DsrType } from '../shared/compliance.ts';

// The type list and labels live in shared/compliance.ts so the UI uses the same ones.
export { DSR_TYPES, DSR_TYPE_LABEL };
export type { DsrType };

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
  /** How it arrived; imports from the website form are 'web'. */
  channel?: DsrChannel;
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

/** Records with the same phone (last 10 digits) or the same email as the request. Never by name. */
export function matches<T extends { phone: string; email: string }>(rows: T[], r: { phone: string; email: string }): T[] {
  const pk = phoneKey(r.phone);
  const email = r.email.trim().toLowerCase();
  return rows.filter((x) => (pk.length >= 7 && phoneKey(x.phone) === pk) || (!!email && x.email.toLowerCase() === email));
}

export interface LoggedRequest {
  inserted: boolean;
  /** dsr_requests id of the new row (0 when it was already logged). */
  id: number;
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
  const res = run(
    app.db,
    `INSERT OR IGNORE INTO dsr_requests (request_type, received_at, name, phone, email, message, form_name, source_page, notice_version, subject_hash,
      matched_leads, matched_clients, imported_at, channel)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.request_type, r.received_at, r.name, r.phone, r.email, r.message, r.form_name, r.source_page, r.notice_version, subjectHash(r),
    leads.length, clients.length, now, r.channel ?? 'web'
  );
  const inserted = res.changes > 0;
  const out: LoggedRequest = { inserted, id: inserted ? res.lastInsertRowid : 0, withdrawnLeads: 0, withdrawnClients: 0 };
  if (!inserted || r.request_type !== 'withdraw-consent') return out;
  const day = r.received_at.slice(0, 10);
  const summary = `Marketing consent withdrawn (${!r.channel || r.channel === 'web' ? 'website data request' : `data request by ${r.channel.replace('_', ' ')}`}, ${day})`;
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
