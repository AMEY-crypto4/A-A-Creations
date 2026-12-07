// One-time recovery codes: 10 random codes shown once, stored as SHA-256 hashes, each usable once.
// The codes carry 50 bits of randomness, so a fast hash is enough (no password-style stretching needed).
import { randomInt } from 'node:crypto';
import { all, run } from '../db.ts';
import type { DB } from '../db.ts';
import { sha256Hex } from './sessions.ts';
import { RECOVERY_CODE_COUNT } from '../../shared/constants.ts';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function normaliseRecoveryCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  while (codes.length < count) {
    let s = '';
    for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    const code = `${s.slice(0, 5)}-${s.slice(5)}`;
    if (!codes.includes(code)) codes.push(code);
  }
  return codes;
}

/** Replaces all of a user's recovery codes. Returns the new plain codes (to show once). */
export function replaceRecoveryCodes(db: DB, userId: number, nowIso: string): string[] {
  const codes = generateRecoveryCodes();
  run(db, 'DELETE FROM recovery_codes WHERE user_id = ?', userId);
  for (const c of codes) {
    run(db, 'INSERT INTO recovery_codes (user_id, code_hash, created_at) VALUES (?, ?, ?)', userId, sha256Hex(normaliseRecoveryCode(c)), nowIso);
  }
  return codes;
}

/** Marks a matching unused code as used. Returns true if one matched. */
export function useRecoveryCode(db: DB, userId: number, code: string, nowIso: string): boolean {
  const norm = normaliseRecoveryCode(code);
  if (norm.length !== 10) return false;
  const r = run(
    db,
    'UPDATE recovery_codes SET used_at = ? WHERE id = (SELECT id FROM recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL LIMIT 1)',
    nowIso,
    userId,
    sha256Hex(norm)
  );
  return r.changes === 1;
}

export function remainingRecoveryCodes(db: DB, userId: number): number {
  const rows = all<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM recovery_codes WHERE user_id = ? AND used_at IS NULL', userId);
  return rows[0]?.n ?? 0;
}
