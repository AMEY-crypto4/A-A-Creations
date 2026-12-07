// Small shared helpers: dates (the owner's local calendar), activity timeline, settings.
import { run, one } from './db.ts';
import type { DB } from './db.ts';
import type { AppContext } from './router.ts';

export function isoNow(app: AppContext): string {
  return new Date(app.now()).toISOString();
}

/** YYYY-MM-DD in the machine's local time zone (the owner's PC runs on IST). */
export function localDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function today(app: AppContext): string {
  return localDate(app.now());
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface ActivityInput {
  kind: string;
  summary: string;
  leadId?: number | null;
  clientId?: number | null;
  projectId?: number | null;
  refType?: string | null;
  refId?: number | null;
  /** Contact log entries only: how and with what result. */
  channel?: string | null;
  outcome?: string | null;
}

/** Appends an event to the lead/client/project timeline. Keep summaries short and factual. */
export function logActivity(app: AppContext, a: ActivityInput): void {
  run(
    app.db,
    'INSERT INTO activities (at, lead_id, client_id, project_id, kind, summary, ref_type, ref_id, channel, outcome) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    isoNow(app),
    a.leadId ?? null,
    a.clientId ?? null,
    a.projectId ?? null,
    a.kind,
    a.summary.slice(0, 1200),
    a.refType ?? null,
    a.refId ?? null,
    a.channel ?? null,
    a.outcome ?? null
  );
}

export function getSetting(db: DB, key: string): string | null {
  return one<{ value: string }>(db, 'SELECT value FROM settings WHERE key = ?', key)?.value ?? null;
}

export function setSetting(db: DB, key: string, value: string, nowIso: string): void {
  run(db, 'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', key, value, nowIso);
}

/** Digits only, last 10 digits (Indian mobile without country code), for de-duplication. */
export function phoneKey(phone: string): string {
  const d = phone.replace(/\D+/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}
