// Private remote access through Tailscale Serve: config parsing, the Host + identity guard, Secure cookies
// and the audit trail. Studio still listens on 127.0.0.1 only; these tests send the headers Tailscale Serve
// adds when it forwards a request from one of the owner's devices.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { parseRemoteAccess } from '../server/config.ts';
import { Client, rawRequest, startTestServer } from './helpers.ts';
import type { TestServer } from './helpers.ts';

const ORIGIN = 'https://studio-pc.tail1234.ts.net';
const HOST = 'studio-pc.tail1234.ts.net';
const LOGIN = 'owner@example.com';

describe('parseRemoteAccess', () => {
  test('off when STUDIO_REMOTE_ORIGIN is empty', () => {
    expect(parseRemoteAccess(undefined, undefined)).toBeNull();
    expect(parseRemoteAccess('  ', 'x@y.com')).toBeNull();
  });

  test('accepts a Tailscale https address and normalises logins', () => {
    expect(parseRemoteAccess('https://Studio-PC.tail1234.ts.net/', ' Owner@Example.com , owner@example.com ')).toEqual({
      origin: ORIGIN,
      host: HOST,
      logins: [LOGIN]
    });
  });

  test.each([
    'http://studio-pc.tail1234.ts.net',
    'https://studio-pc.tail1234.ts.net:8443',
    'https://studio-pc.tail1234.ts.net/studio',
    'https://studio-pc.tail1234.ts.net/?a=1',
    'https://user:pw@studio-pc.tail1234.ts.net',
    'https://studio.example.com',
    'https://tail1234.ts.net',
    'https://a.studio-pc.tail1234.ts.net',
    'https://192.168.1.5',
    'not a url'
  ])('refuses %s', (origin) => {
    expect(() => parseRemoteAccess(origin, LOGIN)).toThrow(/STUDIO_REMOTE_ORIGIN/);
  });

  test('needs at least one valid login', () => {
    expect(() => parseRemoteAccess(ORIGIN, '')).toThrow(/STUDIO_REMOTE_LOGINS/);
    expect(() => parseRemoteAccess(ORIGIN, 'owner')).toThrow(/not a Tailscale login/);
  });
});

describe('remote access off (the default)', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await startTestServer();
  });
  afterAll(async () => {
    await t.close();
  });

  test('proxied requests are refused, local ones still work', async () => {
    const viaTailscale = await rawRequest(t.port, 'GET', '/api/auth/status', { 'Tailscale-User-Login': LOGIN });
    expect(viaTailscale.status).toBe(421);
    expect(viaTailscale.json.error.code).toBe('remote_off');
    const viaProxy = await rawRequest(t.port, 'GET', '/api/auth/status', { 'X-Forwarded-For': '100.64.0.2' });
    expect(viaProxy.status).toBe(421);
    const tsHost = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: HOST });
    expect(tsHost.status).toBe(421);
    expect((await rawRequest(t.port, 'GET', '/api/auth/status')).status).toBe(200);
  });

  test('Settings reports remote access as off', async () => {
    const c = new Client(t);
    await c.setup();
    const about = await c.get('/api/settings/about');
    expect(about.json.remote).toBeNull();
  });
});

describe('remote access on', () => {
  let t: TestServer;
  let local: Client;
  beforeAll(async () => {
    t = await startTestServer({ env: { STUDIO_REMOTE_ORIGIN: ORIGIN, STUDIO_REMOTE_LOGINS: LOGIN } });
    local = new Client(t);
    await local.setup();
  });
  afterAll(async () => {
    await t.close();
  });

  const tailscale = (login = LOGIN) => ({ Host: HOST, 'Tailscale-User-Login': login, 'Tailscale-User-Name': 'Owner', 'X-Forwarded-For': '100.64.0.2' });

  test('only an allowed Tailscale login gets through', async () => {
    const ok = await rawRequest(t.port, 'GET', '/api/auth/status', tailscale('Owner@Example.com'));
    expect(ok.status).toBe(200);
    const noIdentity = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: HOST });
    expect(noIdentity.status).toBe(403);
    expect(noIdentity.json.error.code).toBe('remote_identity');
    const funnelLike = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: HOST, 'X-Forwarded-For': '203.0.113.9' });
    expect(funnelLike.status).toBe(403);
    const stranger = await rawRequest(t.port, 'GET', '/api/auth/status', tailscale('someone@example.com'));
    expect(stranger.status).toBe(403);
    const otherDevice = await rawRequest(t.port, 'GET', '/api/auth/status', { ...tailscale(), Host: 'other-pc.tail1234.ts.net' });
    expect(otherDevice.status).toBe(421);
  });

  test('works when the proxy rewrites Host to the loopback address', async () => {
    const res = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: `127.0.0.1:${t.port}`, 'Tailscale-User-Login': LOGIN });
    expect(res.status).toBe(200);
    const anonymous = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: `127.0.0.1:${t.port}`, 'X-Forwarded-For': '100.64.0.2' });
    expect(anonymous.status).toBe(403);
  });

  test('this computer still works without Tailscale', async () => {
    expect((await local.get('/api/auth/sessions')).status).toBe(200);
  });

  test('sign-in from a phone: Secure cookie, writes allowed from the Tailscale origin, audited', async () => {
    const phone = new Client(t);
    phone.secret = local.secret;
    phone.lastStep = local.lastStep;
    phone.baseHeaders = tailscale();
    phone.origin = ORIGIN;
    const res = await phone.req('POST', '/api/auth/login', { password: 'correct horse battery staple', code: phone.code() });
    local.lastStep = phone.lastStep;
    expect(res.status).toBe(200);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');

    const lead = await phone.post('/api/leads', { business_name: 'Phone Test Jewellers', phone: '+91 00000 00002' });
    expect(lead.status).toBe(200);

    const row = t.app.ctx.db.prepare("SELECT details FROM audit_log WHERE action = 'sign_in' ORDER BY id DESC LIMIT 1").get() as { details: string };
    expect(JSON.parse(row.details)).toMatchObject({ via: 'tailscale' });
    expect(row.details).not.toContain('@');

    const about = await phone.get('/api/settings/about');
    expect(about.json.remote).toEqual({ address: ORIGIN, logins: [LOGIN] });
  });

  test('a write from a foreign origin through Tailscale is refused', async () => {
    const phone = new Client(t);
    phone.baseHeaders = tailscale();
    phone.origin = 'https://evil.example';
    const res = await phone.post('/api/auth/login', { password: 'x', code: '000000' });
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe('csrf');
  });

  test('a local sign-in cookie has no Secure flag (plain http on 127.0.0.1)', async () => {
    const res = await local.login();
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).not.toContain('Secure');
  });
});
