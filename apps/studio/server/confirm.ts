// Confirm tokens for destructive actions (erasure, retention purge). The preview returns a token bound to
// the action, the target and a hash of exactly what it showed; the action recomputes the plan and only runs
// if the hash still matches and the token is under 10 minutes old. The key lives in memory only, so a
// restart invalidates every outstanding token.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { badRequest, conflict } from './errors.ts';

const KEY = randomBytes(32);
export const CONFIRM_TTL_MS = 10 * 60_000;

/** Stable SHA-256 of a plan (ids and counts only). */
export function planHash(plan: unknown): string {
  return createHash('sha256').update(JSON.stringify(plan)).digest('hex');
}

function mac(action: string, target: string, hash: string, exp: number): string {
  return createHmac('sha256', KEY).update(`${action}\n${target}\n${hash}\n${exp}`).digest('base64url');
}

export function issueConfirmToken(action: string, target: string | number, hash: string, nowMs: number): { token: string; expiresAt: string } {
  const exp = nowMs + CONFIRM_TTL_MS;
  return { token: `${exp}.${mac(action, String(target), hash, exp)}`, expiresAt: new Date(exp).toISOString() };
}

/**
 * Throws 400 for a missing or forged token, 409 when it expired or the data changed since the preview
 * (the caller passes the hash of the plan it is about to run).
 */
export function checkConfirmToken(token: unknown, action: string, target: string | number, hash: string, nowMs: number): void {
  if (typeof token !== 'string' || !/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(token)) throw badRequest('Preview first, then confirm (the confirm token is missing).');
  const [expText, sig] = token.split('.') as [string, string];
  const exp = Number(expText);
  if (exp < nowMs) throw conflict('The preview is more than 10 minutes old. Preview again, then confirm.');
  const expected = Buffer.from(mac(action, String(target), hash, exp));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    // Either forged, or the records changed since the preview (so the plan hash differs).
    throw conflict('The records changed since the preview (or the token is not valid). Preview again, then confirm.');
  }
}
