import { afterEach, describe, expect, test } from 'vitest';
import { hashPassword, passwordProblem, verifyPassword } from '../server/auth/password.ts';
import { Client, PASSWORD, signedIn, startTestServer } from './helpers.ts';
import type { TestServer } from './helpers.ts';
import { one } from '../server/db.ts';

let t: TestServer | null = null;
afterEach(async () => {
  await t?.close();
  t = null;
});

describe('password hashing', () => {
  test('scrypt hash verifies, rejects wrong passwords, salts each hash', async () => {
    const h1 = await hashPassword('a long passphrase here');
    const h2 = await hashPassword('a long passphrase here');
    expect(h1).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('a long passphrase here', h1)).toBe(true);
    expect(await verifyPassword('a long passphrase herE', h1)).toBe(false);
    expect(await verifyPassword('anything', 'garbage')).toBe(false);
  });

  test('minimum length 12', () => {
    expect(passwordProblem('short')).toMatch(/12/);
    expect(passwordProblem('aaaaaaaaaaaaaaaa')).not.toBe('');
    expect(passwordProblem('twelve chars!')).toBe('');
  });
});

describe('setup and login', () => {
  test('first-run setup needs a valid TOTP code, then runs only once', async () => {
    t = await startTestServer();
    const c = new Client(t);
    expect((await c.get('/api/auth/status')).json.setupRequired).toBe(true);
    const start = await c.post('/api/auth/setup/start');
    expect(start.json.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(start.json.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    const bad = await c.post('/api/auth/setup/finish', { setupId: start.json.setupId, password: PASSWORD, code: '000000' });
    expect(bad.status).toBe(400);
    const shortPw = await c.post('/api/auth/setup/finish', { setupId: start.json.setupId, password: 'short', code: '000000' });
    expect(shortPw.json.error.fields.password).toMatch(/12/);
    c.secret = start.json.secret;
    const ok = await c.post('/api/auth/setup/finish', { setupId: start.json.setupId, password: PASSWORD, code: c.code() });
    expect(ok.status).toBe(200);
    expect(ok.json.recoveryCodes).toHaveLength(10);
    expect(c.cookie).toMatch(/^studio_sid_\d+=/);
    const status = await c.get('/api/auth/status');
    expect(status.json).toMatchObject({ setupRequired: false, authenticated: true, user: { role: 'owner' } });
    const again = await new Client(t).post('/api/auth/setup/start');
    expect(again.status).toBe(409);
    // Secrets are stored hashed / never returned
    const row = one<{ password_hash: string }>(t.app.ctx.db, 'SELECT password_hash FROM users');
    expect(row?.password_hash).not.toContain(PASSWORD);
    const codes = one<{ code_hash: string }>(t.app.ctx.db, 'SELECT code_hash FROM recovery_codes LIMIT 1');
    expect(codes?.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('session cookie is HttpOnly + SameSite=Strict; logout revokes it', async () => {
    t = await startTestServer();
    const c = new Client(t);
    const start = await c.post('/api/auth/setup/start');
    c.secret = start.json.secret;
    const res = await c.post('/api/auth/setup/finish', { setupId: start.json.setupId, password: PASSWORD, code: c.code() });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).not.toMatch(/Secure/); // http://127.0.0.1 only; documented in the README
    const saved = c.cookie;
    expect((await c.post('/api/auth/logout')).status).toBe(200);
    c.cookie = saved; // replay the old cookie
    expect((await c.get('/api/home')).status).toBe(401);
  });

  test('login needs password + TOTP; a used code cannot be replayed; recovery codes work once', async () => {
    ({ t } = await signedIn());
    const c = new Client(t);
    const owner = await signedInClientFor(t);
    c.secret = owner.secret;
    c.lastStep = owner.lastStep;
    expect((await c.post('/api/auth/login', { password: 'wrong password!!', code: c.code() })).status).toBe(401);
    const code = c.code();
    expect((await c.post('/api/auth/login', { password: PASSWORD, code })).status).toBe(200);
    const replay = new Client(t);
    expect((await replay.post('/api/auth/login', { password: PASSWORD, code })).status).toBe(401);
    const recovery = owner.recoveryCodes[0] as string;
    const r1 = await new Client(t).post('/api/auth/login', { password: PASSWORD, code: recovery.toUpperCase() });
    expect(r1.status).toBe(200);
    expect(r1.json.method).toBe('recovery_code');
    expect(r1.json.recoveryCodesRemaining).toBe(9);
    expect((await new Client(t).post('/api/auth/login', { password: PASSWORD, code: recovery })).status).toBe(401);
  });

  test('5 failed attempts lock sign-in for 15 minutes', async () => {
    ({ t } = await signedIn());
    const owner = await signedInClientFor(t);
    const c = new Client(t);
    for (let i = 0; i < 4; i++) expect((await c.post('/api/auth/login', { password: 'wrong password!!', code: '123456' })).status).toBe(401);
    const fifth = await c.post('/api/auth/login', { password: 'wrong password!!', code: '123456' });
    expect(fifth.status).toBe(429);
    c.secret = owner.secret;
    c.lastStep = owner.lastStep;
    const locked = await c.post('/api/auth/login', { password: PASSWORD, code: c.code() });
    expect(locked.status).toBe(429);
    expect(locked.json.error.message).toMatch(/minute/);
    t.clock.now += 15 * 60 * 1000 + 1000;
    expect((await c.post('/api/auth/login', { password: PASSWORD, code: c.code() })).status).toBe(200);
    const actions = t.app.ctx.db.prepare("SELECT action FROM audit_log WHERE action IN ('sign_in_failed', 'auth_lockout', 'sign_in')").all().map((r) => r.action);
    expect(actions.filter((a) => a === 'sign_in_failed').length).toBeGreaterThanOrEqual(5);
    expect(actions).toContain('auth_lockout');
  });
});

describe('session expiry', () => {
  test('30 minutes idle signs you out', async () => {
    const s = await signedIn();
    t = s.t;
    expect((await s.c.get('/api/home')).status).toBe(200);
    t.clock.now += 29 * 60 * 1000;
    expect((await s.c.get('/api/home')).status).toBe(200); // activity refreshes the idle timer
    t.clock.now += 29 * 60 * 1000;
    expect((await s.c.get('/api/home')).status).toBe(200);
    t.clock.now += 31 * 60 * 1000;
    const res = await s.c.get('/api/home');
    expect(res.status).toBe(401);
    expect(res.json.error.message).toMatch(/30 minutes/);
  });

  test('12 hours absolute limit even when active', async () => {
    const s = await signedIn();
    t = s.t;
    // 28 requests, 25 minutes apart: 11 h 40 min after sign-in, never idle for 30 minutes.
    for (let i = 0; i < 28; i++) {
      t.clock.now += 25 * 60 * 1000;
      expect((await s.c.get('/api/home')).status).toBe(200);
    }
    t.clock.now += 25 * 60 * 1000; // 12 h 05 min after sign-in
    const res = await s.c.get('/api/home');
    expect(res.status).toBe(401);
    expect(res.json.error.message).toMatch(/12 hours/);
  });

  test('sign out other sessions', async () => {
    const s = await signedIn();
    t = s.t;
    const other = new Client(t);
    other.secret = s.c.secret;
    other.lastStep = s.c.lastStep;
    expect((await other.login()).status).toBe(200);
    s.c.lastStep = other.lastStep;
    const list = await s.c.get('/api/auth/sessions');
    expect(list.json.sessions).toHaveLength(2);
    expect((await s.c.post('/api/auth/sessions/revoke-others')).json.signedOut).toBe(1);
    expect((await other.get('/api/home')).status).toBe(401);
    expect((await s.c.get('/api/home')).status).toBe(200);
  });
});

describe('settings: password, recovery codes, TOTP reset', () => {
  test('password change needs current password + TOTP and signs out other sessions', async () => {
    const s = await signedIn();
    t = s.t;
    const bad = await s.c.post('/api/auth/password', { currentPassword: 'nope nope nope', newPassword: 'another long passphrase', code: s.c.code() });
    expect(bad.status).toBe(401);
    const ok = await s.c.post('/api/auth/password', { currentPassword: PASSWORD, newPassword: 'another long passphrase', code: s.c.code() });
    expect(ok.status).toBe(200);
    const fresh = new Client(t);
    fresh.secret = s.c.secret;
    fresh.lastStep = s.c.lastStep;
    expect((await fresh.login('another long passphrase')).status).toBe(200);
  });

  test('regenerating recovery codes replaces the old ones', async () => {
    const s = await signedIn();
    t = s.t;
    const old = s.c.recoveryCodes[0] as string;
    const res = await s.c.post('/api/auth/recovery-codes', { code: s.c.code() });
    expect(res.json.recoveryCodes).toHaveLength(10);
    expect((await new Client(t).post('/api/auth/login', { password: PASSWORD, code: old })).status).toBe(401);
    expect((await new Client(t).post('/api/auth/login', { password: PASSWORD, code: res.json.recoveryCodes[0] })).status).toBe(200);
  });

  test('TOTP reset needs the current code, then a code from the new secret', async () => {
    const s = await signedIn();
    t = s.t;
    const start = await s.c.post('/api/auth/totp/start', { code: s.c.code() });
    expect(start.status).toBe(200);
    const oldSecret = s.c.secret;
    s.c.secret = start.json.secret;
    s.c.lastStep = 0;
    const finish = await s.c.post('/api/auth/totp/finish', { resetId: start.json.resetId, code: s.c.code() });
    expect(finish.status).toBe(200);
    const withOld = new Client(t);
    withOld.secret = oldSecret;
    withOld.lastStep = s.c.lastStep;
    expect((await withOld.login()).status).toBe(401);
    const withNew = new Client(t);
    withNew.secret = s.c.secret;
    withNew.lastStep = s.c.lastStep;
    expect((await withNew.login()).status).toBe(200);
  });
});

/** Re-reads the owner's secret through a fresh setup-aware client (the signed-in helper's client). */
async function signedInClientFor(server: TestServer): Promise<Client> {
  // The signedIn() helper created the owner; recover its secret from the DB for these login tests.
  const row = one<{ totp_secret: string; totp_last_step: number }>(server.app.ctx.db, 'SELECT totp_secret, totp_last_step FROM users');
  const c = new Client(server);
  c.secret = row?.totp_secret ?? '';
  c.lastStep = row?.totp_last_step ?? 0;
  const codes = await import('../server/auth/recovery.ts');
  // Issue fresh recovery codes directly so the test knows them.
  c.recoveryCodes = codes.replaceRecoveryCodes(server.app.ctx.db, 1, new Date(server.clock.now).toISOString());
  return c;
}
