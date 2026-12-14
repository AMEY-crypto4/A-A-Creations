// Server-side sessions: random 32-byte token in an HttpOnly, SameSite=Strict cookie; only its SHA-256 is
// stored. 30-minute idle timeout, 12-hour absolute limit, explicit logout and "sign out other sessions".
import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { all, one, run } from '../db.ts';
import type { DB } from '../db.ts';
import type { AuthUser } from '../router.ts';
import type { Role } from '../../shared/constants.ts';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from '../../shared/constants.ts';

export function sha256Hex(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export function cookieName(port: number): string {
  return `studio_sid_${port}`;
}

/**
 * HttpOnly + SameSite=Strict + Path=/ always. Secure is added for remote access (https through Tailscale
 * Serve) and left off on this computer, which uses plain http://127.0.0.1 where browsers would drop it.
 */
export function sessionCookie(port: number, token: string, secure = false): string {
  return `${cookieName(port)}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(SESSION_ABSOLUTE_MS / 1000)}${secure ? '; Secure' : ''}`;
}

export function clearSessionCookie(port: number, secure = false): string {
  return `${cookieName(port)}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      const value = part.slice(idx + 1).trim();
      return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : null;
    }
  }
  return null;
}

export function createSession(db: DB, userId: number, now: number, userAgent: string): { token: string; id: number } {
  const token = randomBytes(32).toString('base64url');
  const r = run(
    db,
    'INSERT INTO sessions (user_id, token_hash, created_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?)',
    userId,
    sha256Hex(token),
    now,
    now,
    userAgent.slice(0, 160)
  );
  return { token, id: r.lastInsertRowid };
}

interface SessionRow {
  id: number;
  user_id: number;
  created_at: number;
  last_seen_at: number;
  revoked_at: number | null;
  username: string;
  role: Role;
}

export type SessionCheck =
  | { ok: true; sessionId: number; user: AuthUser }
  | { ok: false; reason: 'missing' | 'revoked' | 'idle' | 'expired' };

/** Validates a token, applies the idle and absolute limits, and refreshes last_seen_at. */
export function checkSession(db: DB, token: string | null, now: number, touch = true): SessionCheck {
  if (!token) return { ok: false, reason: 'missing' };
  const row = one<SessionRow>(
    db,
    `SELECT s.id, s.user_id, s.created_at, s.last_seen_at, s.revoked_at, u.username, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    sha256Hex(token)
  );
  if (!row) return { ok: false, reason: 'missing' };
  if (row.revoked_at) return { ok: false, reason: 'revoked' };
  if (now - row.created_at > SESSION_ABSOLUTE_MS) {
    run(db, "UPDATE sessions SET revoked_at = ?, revoked_reason = 'expired' WHERE id = ?", now, row.id);
    return { ok: false, reason: 'expired' };
  }
  if (now - row.last_seen_at > SESSION_IDLE_MS) {
    run(db, "UPDATE sessions SET revoked_at = ?, revoked_reason = 'idle' WHERE id = ?", now, row.id);
    return { ok: false, reason: 'idle' };
  }
  if (touch) run(db, 'UPDATE sessions SET last_seen_at = ? WHERE id = ?', now, row.id);
  return { ok: true, sessionId: row.id, user: { id: row.user_id, username: row.username, role: row.role } };
}

export function revokeSession(db: DB, id: number, now: number, reason = 'logout'): void {
  run(db, 'UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL', now, reason, id);
}

export function revokeOtherSessions(db: DB, userId: number, keepId: number | null, now: number, reason = 'signed_out_elsewhere'): number {
  return run(
    db,
    'UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE user_id = ? AND revoked_at IS NULL AND id IS NOT ?',
    now,
    reason,
    userId,
    keepId
  ).changes;
}

export interface SessionInfo {
  id: number;
  created_at: number;
  last_seen_at: number;
  user_agent: string;
  current: boolean;
  expires_at: number;
}

/** Active sessions (not revoked, within both limits). */
export function listSessions(db: DB, userId: number, currentId: number | null, now: number): SessionInfo[] {
  const rows = all<{ id: number; created_at: number; last_seen_at: number; user_agent: string }>(
    db,
    'SELECT id, created_at, last_seen_at, user_agent FROM sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY last_seen_at DESC',
    userId
  );
  return rows
    .filter((r) => now - r.created_at <= SESSION_ABSOLUTE_MS && now - r.last_seen_at <= SESSION_IDLE_MS)
    .map((r) => ({
      ...r,
      current: r.id === currentId,
      expires_at: Math.min(r.created_at + SESSION_ABSOLUTE_MS, r.last_seen_at + SESSION_IDLE_MS)
    }));
}
