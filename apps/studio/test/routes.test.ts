import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { PUBLIC_ROUTES } from '../server/routes/index.ts';
import { Client, rawRequest, signedIn } from './helpers.ts';
import type { TestServer } from './helpers.ts';

let t: TestServer;
let owner: Client;

beforeAll(async () => {
  ({ t, c: owner } = await signedIn());
});
afterAll(async () => {
  await t.close();
});

function concrete(path: string): string {
  return path.replace(/:[A-Za-z]+/g, '1');
}

describe('route table', () => {
  test('only setup, login and status are public', () => {
    const pub = t.app.router.routes.filter((r) => r.access === 'public').map((r) => `${r.method} ${r.path}`);
    expect(pub.sort()).toEqual([...PUBLIC_ROUTES].sort());
    expect(t.app.router.routes.length).toBeGreaterThan(50);
  });

  test('every other /api route returns 401 without a session (iterating the router table)', async () => {
    const anon = new Client(t);
    const checked: string[] = [];
    for (const route of t.app.router.routes) {
      if (route.access === 'public') continue;
      const res = await anon.req(route.method, concrete(route.path), route.method === 'GET' ? undefined : {});
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect(res.json.error.code).toBe('unauthorized');
      checked.push(`${route.method} ${route.path}`);
    }
    expect(checked.length).toBe(t.app.router.routes.length - PUBLIC_ROUTES.length);
  });

  test('a forged or expired cookie is refused', async () => {
    const res = await rawRequest(t.port, 'GET', '/api/home', { Cookie: `studio_sid_${t.port}=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` });
    expect(res.status).toBe(401);
  });

  test('unknown routes 404, wrong methods 405', async () => {
    expect((await owner.get('/api/nope')).status).toBe(404);
    expect((await owner.req('PATCH', '/api/home', {})).status).toBe(405);
  });
});

describe('CSRF', () => {
  const body = JSON.stringify({ business_name: 'CSRF test' });
  const base = () => ({ Cookie: owner.cookie, 'Content-Type': 'application/json' });

  test('mutations without X-Studio: 1 are refused', async () => {
    const res = await rawRequest(t.port, 'POST', '/api/leads', { ...base(), Origin: t.base, 'Sec-Fetch-Site': 'same-origin' }, body);
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe('csrf');
  });

  test('a foreign Origin is refused', async () => {
    const res = await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1', Origin: 'https://evil.example' }, body);
    expect(res.status).toBe(403);
  });

  test('Sec-Fetch-Site cross-site is refused', async () => {
    const res = await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1', Origin: t.base, 'Sec-Fetch-Site': 'cross-site' }, body);
    expect(res.status).toBe(403);
  });

  test('no Origin and no Sec-Fetch-Site is refused; Origin "null" needs Sec-Fetch-Site same-origin', async () => {
    expect((await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1' }, body)).status).toBe(403);
    expect((await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1', Origin: 'null' }, body)).status).toBe(403);
    const ok = await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1', Origin: 'null', 'Sec-Fetch-Site': 'same-origin' }, body);
    expect(ok.status).toBe(200);
  });

  test('a same-origin request with the header passes', async () => {
    const res = await rawRequest(t.port, 'POST', '/api/leads', { ...base(), 'X-Studio': '1', Origin: t.base }, body);
    expect(res.status).toBe(200);
  });

  test('text/plain bodies are refused (no simple-request CSRF)', async () => {
    const res = await rawRequest(t.port, 'POST', '/api/leads', { Cookie: owner.cookie, 'Content-Type': 'text/plain', 'X-Studio': '1', Origin: t.base }, body);
    expect(res.status).toBe(415);
  });
});

describe('transport hardening', () => {
  test('security headers on API and UI responses', async () => {
    for (const p of ['/api/auth/status', '/']) {
      const res = await rawRequest(t.port, 'GET', p);
      expect(res.headers['content-security-policy']).toContain("default-src 'self'");
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(res.headers['content-security-policy']).toContain("script-src 'self'");
      expect(res.headers['content-security-policy']).not.toContain('unsafe-inline');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    }
    expect((await rawRequest(t.port, 'GET', '/api/auth/status')).headers['cache-control']).toBe('no-store');
  });

  test('requests for another Host are refused (DNS rebinding guard)', async () => {
    const res = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: 'evil.example' });
    expect(res.status).toBe(421);
    const lan = await rawRequest(t.port, 'GET', '/api/auth/status', { Host: `192.168.1.5:${t.port}` });
    expect(lan.status).toBe(421);
  });

  test('body size limit and bad JSON give clean errors without stack traces', async () => {
    const big = JSON.stringify({ business_name: 'x'.repeat(70 * 1024) });
    const res = await owner.req('POST', '/api/leads', JSON.parse(big));
    expect(res.status).toBe(413);
    const bad = await rawRequest(t.port, 'POST', '/api/leads', { Cookie: owner.cookie, 'Content-Type': 'application/json', 'X-Studio': '1', Origin: t.base }, '{"oops":');
    expect(bad.status).toBe(400);
    expect(bad.text).not.toMatch(/at .*\.ts:\d+/);
    const val = await owner.post('/api/leads', { business_name: '' });
    expect(val.status).toBe(400);
    expect(val.json.error.fields.business_name).toBe('Required.');
  });

  test('mass assignment: unknown fields are ignored', async () => {
    const res = await owner.post('/api/leads', { business_name: 'Mass test', id: 999, client_id: 5, consent_service: true, created_at: '2000-01-01' });
    expect(res.status).toBe(200);
    expect(res.json.lead.id).not.toBe(999);
    expect(res.json.lead.client_id).toBeNull();
    expect(res.json.lead.consent_service).toBeNull();
    expect(res.json.lead.created_at).not.toBe('2000-01-01');
  });
});
