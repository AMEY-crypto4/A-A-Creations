// Auth routes: first-run setup (password + mandatory TOTP + recovery codes), login, logout, password change,
// recovery-code regeneration, TOTP reset and session management.
import { randomBytes } from 'node:crypto';
import { one, run, tx } from '../db.ts';
import { reply, currentUser } from '../router.ts';
import type { AppContext, Ctx, Router } from '../router.ts';
import { HttpError, conflict, invalid, unauthorized, notFound } from '../errors.ts';
import { parse, paramId, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow } from '../util.ts';
import { hashPassword, passwordProblem, verifyPassword } from '../auth/password.ts';
import { formatSecret, generateTotpSecret, otpauthUri, verifyTotp } from '../auth/totp.ts';
import { replaceRecoveryCodes, remainingRecoveryCodes, useRecoveryCode } from '../auth/recovery.ts';
import {
  clearSessionCookie,
  createSession,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  sessionCookie
} from '../auth/sessions.ts';
import { qrDataUrl } from '../qr.ts';
import { accessVia, isRemoteRequest } from '../security.ts';
import { LOCKOUT_ATTEMPTS, LOCKOUT_MS, SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from '../../shared/constants.ts';
import type { Role } from '../../shared/constants.ts';

const ISSUER = 'A&A Studio';
const PENDING_TTL_MS = 10 * 60 * 1000;
const OWNER_USERNAME = 'owner';

interface UserRow {
  id: number;
  username: string;
  role: Role;
  password_hash: string;
  totp_secret: string;
  totp_last_step: number;
  failed_logins: number;
  locked_until: number;
}

function ownerRow(app: AppContext): UserRow | undefined {
  return one<UserRow>(app.db, "SELECT * FROM users WHERE role = 'owner' ORDER BY id LIMIT 1");
}

function userRow(app: AppContext, id: number): UserRow {
  const u = one<UserRow>(app.db, 'SELECT * FROM users WHERE id = ?', id);
  if (!u) throw unauthorized();
  return u;
}

function prunePending(app: AppContext): void {
  const now = app.now();
  for (const [k, p] of app.pendingTotp) if (p.expiresAt < now) app.pendingTotp.delete(k);
  while (app.pendingTotp.size > 20) {
    const first = app.pendingTotp.keys().next().value;
    if (first === undefined) break;
    app.pendingTotp.delete(first);
  }
}

async function newPending(app: AppContext, userId: number | null): Promise<{ id: string; secret: string; secretFormatted: string; otpauthUri: string; qrDataUrl: string }> {
  prunePending(app);
  const id = randomBytes(16).toString('hex');
  const secret = generateTotpSecret();
  app.pendingTotp.set(id, { secret, userId, expiresAt: app.now() + PENDING_TTL_MS });
  const uri = otpauthUri(secret, OWNER_USERNAME, ISSUER);
  return { id, secret, secretFormatted: formatSecret(secret), otpauthUri: uri, qrDataUrl: await qrDataUrl(uri) };
}

function lockedMessage(until: number, now: number): HttpError {
  const minutes = Math.max(1, Math.ceil((until - now) / 60000));
  return new HttpError(429, 'locked', `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`, undefined, {
    'Retry-After': String(Math.ceil((until - now) / 1000))
  });
}

function assertNotLocked(app: AppContext, user: UserRow): void {
  if (user.locked_until > app.now()) throw lockedMessage(user.locked_until, app.now());
}

/** Counts a failed password/code check. The fifth failure locks sign-in for 15 minutes. */
function recordFailure(app: AppContext, user: UserRow, action: string): HttpError {
  const failures = user.failed_logins + 1;
  if (failures >= LOCKOUT_ATTEMPTS) {
    const until = app.now() + LOCKOUT_MS;
    run(app.db, 'UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ?', until, user.id);
    audit(app.db, isoNow(app), { actor: null, action: 'auth_lockout', targetType: 'user', targetId: user.id, result: 'denied', details: { reason_code: action } });
    return lockedMessage(until, app.now());
  }
  run(app.db, 'UPDATE users SET failed_logins = ? WHERE id = ?', failures, user.id);
  return unauthorized('Wrong password or code.');
}

function clearFailures(app: AppContext, userId: number): void {
  run(app.db, 'UPDATE users SET failed_logins = 0, locked_until = 0 WHERE id = ?', userId);
}

/** Checks a 6-digit TOTP (replay-protected) or, if allowed, a one-time recovery code. */
function checkSecondFactor(app: AppContext, user: UserRow, code: string, allowRecovery: boolean): 'totp' | 'recovery_code' | null {
  const clean = code.trim();
  if (/^\d{6}$/.test(clean.replace(/\s/g, ''))) {
    const step = verifyTotp(user.totp_secret, clean, app.now(), { afterStep: user.totp_last_step });
    if (step === null) return null;
    run(app.db, 'UPDATE users SET totp_last_step = ? WHERE id = ?', step, user.id);
    return 'totp';
  }
  if (allowRecovery && useRecoveryCode(app.db, user.id, clean, isoNow(app))) return 'recovery_code';
  return null;
}

function startSession(ctx: Ctx, userId: number): void {
  const app = ctx.app;
  const { token } = createSession(app.db, userId, app.now(), ctx.userAgent);
  ctx.setCookie(sessionCookie(app.config.port, token, isRemoteRequest(ctx.req, app.config)));
}

const codeField = v.str({ max: 20, required: true });

export default function authRoutes(r: Router): void {
  r.get(
    '/api/auth/status',
    (ctx) => {
      const owner = ownerRow(ctx.app);
      return {
        setupRequired: !owner,
        authenticated: !!ctx.user,
        user: ctx.user ? { username: ctx.user.username, role: ctx.user.role } : null,
        idleTimeoutMinutes: SESSION_IDLE_MS / 60000,
        absoluteTimeoutHours: SESSION_ABSOLUTE_MS / 3600000,
        recoveryCodesRemaining: ctx.user ? remainingRecoveryCodes(ctx.app.db, ctx.user.id) : null
      };
    },
    { access: 'public' }
  );

  r.post(
    '/api/auth/setup/start',
    async (ctx) => {
      if (ownerRow(ctx.app)) throw conflict('Studio is already set up. Sign in instead.');
      const p = await newPending(ctx.app, null);
      return { setupId: p.id, secret: p.secret, secretFormatted: p.secretFormatted, otpauthUri: p.otpauthUri, qrDataUrl: p.qrDataUrl };
    },
    { access: 'public' }
  );

  r.post(
    '/api/auth/setup/finish',
    async (ctx) => {
      const app = ctx.app;
      const body = parse({ setupId: v.str({ max: 64, required: true }), password: v.str({ max: 256, required: true, oneLine: false }), code: codeField }, ctx.body);
      const problem = passwordProblem(body.password);
      if (problem) throw invalid({ password: problem });
      prunePending(app);
      const pending = app.pendingTotp.get(body.setupId);
      if (!pending || pending.userId !== null) throw invalid({ code: 'Setup timed out. Start again.' }, 'Setup timed out. Start again.');
      const step = verifyTotp(pending.secret, body.code, app.now());
      if (step === null) throw invalid({ code: 'That code did not match. Check the time on your phone and try again.' });
      const hash = await hashPassword(body.password);
      const result = tx(app.db, () => {
        if (ownerRow(app)) throw conflict('Studio is already set up. Sign in instead.');
        const now = isoNow(app);
        const userId = run(
          app.db,
          "INSERT INTO users (username, role, password_hash, totp_secret, totp_last_step, created_at, updated_at) VALUES (?, 'owner', ?, ?, ?, ?, ?)",
          OWNER_USERNAME,
          hash,
          pending.secret,
          step,
          now,
          now
        ).lastInsertRowid;
        const codes = replaceRecoveryCodes(app.db, userId, now);
        audit(app.db, now, { actor: { id: userId, username: OWNER_USERNAME, role: 'owner' }, action: 'setup_complete', targetType: 'user', targetId: userId });
        return { userId, codes };
      });
      app.pendingTotp.delete(body.setupId);
      startSession(ctx, result.userId);
      audit(app.db, isoNow(app), { actor: { id: result.userId, username: OWNER_USERNAME, role: 'owner' }, action: 'sign_in', targetType: 'user', targetId: result.userId, details: { method: 'setup', ...accessVia(ctx.req, app.config) } });
      return { recoveryCodes: result.codes };
    },
    { access: 'public' }
  );

  r.post(
    '/api/auth/login',
    async (ctx) => {
      const app = ctx.app;
      const body = parse({ password: v.str({ max: 256, required: true, oneLine: false }), code: codeField }, ctx.body);
      const user = ownerRow(app);
      if (!user) throw conflict('Studio is not set up yet.');
      assertNotLocked(app, user);
      const passwordOk = await verifyPassword(body.password, user.password_hash);
      const method = passwordOk ? checkSecondFactor(app, user, body.code, true) : null;
      if (!passwordOk || !method) {
        audit(app.db, isoNow(app), { actor: null, action: 'sign_in_failed', targetType: 'user', targetId: user.id, result: 'denied', details: accessVia(ctx.req, app.config) });
        throw recordFailure(app, userRow(app, user.id), 'login');
      }
      clearFailures(app, user.id);
      startSession(ctx, user.id);
      const remaining = remainingRecoveryCodes(app.db, user.id);
      audit(app.db, isoNow(app), { actor: { id: user.id, username: user.username, role: user.role }, action: 'sign_in', targetType: 'user', targetId: user.id, details: { method, remaining, ...accessVia(ctx.req, app.config) } });
      return { ok: true, method, recoveryCodesRemaining: remaining };
    },
    { access: 'public' }
  );

  r.post(
    '/api/auth/logout',
    (ctx) => {
      const user = currentUser(ctx);
      if (ctx.sessionId) revokeSession(ctx.app.db, ctx.sessionId, ctx.app.now(), 'logout');
      ctx.setCookie(clearSessionCookie(ctx.app.config.port, isRemoteRequest(ctx.req, ctx.app.config)));
      audit(ctx.app.db, isoNow(ctx.app), { actor: user, action: 'sign_out', targetType: 'user', targetId: user.id });
      return { ok: true };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.post(
    '/api/auth/password',
    async (ctx) => {
      const app = ctx.app;
      const me = currentUser(ctx);
      const body = parse(
        {
          currentPassword: v.str({ max: 256, required: true, oneLine: false }),
          newPassword: v.str({ max: 256, required: true, oneLine: false }),
          code: codeField
        },
        ctx.body
      );
      const problem = passwordProblem(body.newPassword);
      if (problem) throw invalid({ newPassword: problem });
      const user = userRow(app, me.id);
      assertNotLocked(app, user);
      const ok = (await verifyPassword(body.currentPassword, user.password_hash)) && checkSecondFactor(app, user, body.code, false) === 'totp';
      if (!ok) {
        audit(app.db, isoNow(app), { actor: me, action: 'password_change_failed', targetType: 'user', targetId: me.id, result: 'denied' });
        throw recordFailure(app, userRow(app, me.id), 'password_change');
      }
      const hash = await hashPassword(body.newPassword);
      run(app.db, 'UPDATE users SET password_hash = ?, updated_at = ?, failed_logins = 0 WHERE id = ?', hash, isoNow(app), me.id);
      const signedOut = revokeOtherSessions(app.db, me.id, ctx.sessionId, app.now(), 'password_changed');
      audit(app.db, isoNow(app), { actor: me, action: 'password_change', targetType: 'user', targetId: me.id, details: { sessions: signedOut } });
      return { ok: true, otherSessionsSignedOut: signedOut };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.post(
    '/api/auth/recovery-codes',
    (ctx) => {
      const app = ctx.app;
      const me = currentUser(ctx);
      const body = parse({ code: codeField }, ctx.body);
      const user = userRow(app, me.id);
      assertNotLocked(app, user);
      if (checkSecondFactor(app, user, body.code, false) !== 'totp') {
        audit(app.db, isoNow(app), { actor: me, action: 'recovery_codes_failed', targetType: 'user', targetId: me.id, result: 'denied' });
        throw recordFailure(app, userRow(app, me.id), 'recovery_codes');
      }
      const codes = tx(app.db, () => replaceRecoveryCodes(app.db, me.id, isoNow(app)));
      audit(app.db, isoNow(app), { actor: me, action: 'recovery_codes_regenerated', targetType: 'user', targetId: me.id, details: { count: codes.length } });
      return { recoveryCodes: codes };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.post(
    '/api/auth/totp/start',
    async (ctx) => {
      const app = ctx.app;
      const me = currentUser(ctx);
      const body = parse({ code: codeField }, ctx.body);
      const user = userRow(app, me.id);
      assertNotLocked(app, user);
      if (checkSecondFactor(app, user, body.code, false) !== 'totp') {
        audit(app.db, isoNow(app), { actor: me, action: 'totp_reset_failed', targetType: 'user', targetId: me.id, result: 'denied' });
        throw recordFailure(app, userRow(app, me.id), 'totp_reset');
      }
      const p = await newPending(app, me.id);
      return { resetId: p.id, secret: p.secret, secretFormatted: p.secretFormatted, otpauthUri: p.otpauthUri, qrDataUrl: p.qrDataUrl };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.post(
    '/api/auth/totp/finish',
    (ctx) => {
      const app = ctx.app;
      const me = currentUser(ctx);
      const body = parse({ resetId: v.str({ max: 64, required: true }), code: codeField }, ctx.body);
      prunePending(app);
      const pending = app.pendingTotp.get(body.resetId);
      if (!pending || pending.userId !== me.id) throw invalid({ code: 'This reset timed out. Start again.' }, 'This reset timed out. Start again.');
      const step = verifyTotp(pending.secret, body.code, app.now());
      if (step === null) throw invalid({ code: 'That code did not match the new secret.' });
      run(app.db, 'UPDATE users SET totp_secret = ?, totp_last_step = ?, updated_at = ? WHERE id = ?', pending.secret, step, isoNow(app), me.id);
      app.pendingTotp.delete(body.resetId);
      const signedOut = revokeOtherSessions(app.db, me.id, ctx.sessionId, app.now(), 'totp_reset');
      audit(app.db, isoNow(app), { actor: me, action: 'totp_reset', targetType: 'user', targetId: me.id, details: { sessions: signedOut } });
      return { ok: true, otherSessionsSignedOut: signedOut };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.get('/api/auth/sessions', (ctx) => {
    const me = currentUser(ctx);
    return { sessions: listSessions(ctx.app.db, me.id, ctx.sessionId, ctx.app.now()) };
  });

  r.post(
    '/api/auth/sessions/revoke-others',
    (ctx) => {
      const me = currentUser(ctx);
      const n = revokeOtherSessions(ctx.app.db, me.id, ctx.sessionId, ctx.app.now());
      audit(ctx.app.db, isoNow(ctx.app), { actor: me, action: 'sessions_revoked', targetType: 'user', targetId: me.id, details: { sessions: n } });
      return { ok: true, signedOut: n };
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );

  r.delete(
    '/api/auth/sessions/:id',
    (ctx) => {
      const me = currentUser(ctx);
      const id = paramId(ctx.params.id);
      const s = one<{ id: number }>(ctx.app.db, 'SELECT id FROM sessions WHERE id = ? AND user_id = ?', id, me.id);
      if (!s) throw notFound('Session not found.');
      revokeSession(ctx.app.db, id, ctx.app.now(), 'revoked');
      if (id === ctx.sessionId) ctx.setCookie(clearSessionCookie(ctx.app.config.port, isRemoteRequest(ctx.req, ctx.app.config)));
      audit(ctx.app.db, isoNow(ctx.app), { actor: me, action: 'session_revoked', targetType: 'session', targetId: id });
      return reply(200, { ok: true });
    },
    { roles: ['owner', 'collaborator', 'read_only'] }
  );
}
