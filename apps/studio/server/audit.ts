// Append-only audit log. Record who did what to which record. Details may hold ids, counts, file names and
// field NAMES only: never passwords, codes, tokens or personal data (names, phones, emails, notes).
import { run } from './db.ts';
import type { DB } from './db.ts';
import type { AuthUser } from './router.ts';

export type AuditDetails = Record<string, string | number | boolean | string[] | null>;

export interface AuditEvent {
  actor: AuthUser | null;
  action: string;
  targetType?: string;
  targetId?: string | number;
  result?: 'ok' | 'denied' | 'failed';
  details?: AuditDetails;
}

/** Keys that must never appear in audit details. */
const FORBIDDEN_KEYS = /pass|secret|token|code_value|otp|phone|email|name|address|note|message|account|ifsc|upi/i;
const ALLOWED_KEYS = new Set(['fields', 'file', 'reason_code', 'count', 'created', 'updated', 'skipped', 'format', 'method', 'number', 'kind', 'status', 'from', 'to', 'amount_paise', 'remaining', 'sessions', 'reason', 'tables', 'rows', 'mode', 'template', 'version']);

export function sanitiseDetails(details: AuditDetails | undefined): string | null {
  if (!details) return null;
  const clean: AuditDetails = {};
  for (const [k, v] of Object.entries(details)) {
    if (FORBIDDEN_KEYS.test(k) && !ALLOWED_KEYS.has(k)) continue;
    clean[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return JSON.stringify(clean);
}

export function audit(db: DB, nowIso: string, e: AuditEvent): void {
  run(
    db,
    'INSERT INTO audit_log (at, actor_type, actor_id, action, target_type, target_id, result, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    nowIso,
    e.actor ? 'user' : 'system',
    e.actor?.id ?? null,
    e.action,
    e.targetType ?? null,
    e.targetId === undefined ? null : String(e.targetId),
    e.result ?? 'ok',
    sanitiseDetails(e.details)
  );
}
