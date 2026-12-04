import { describe, it, expect, beforeEach, vi } from 'vitest';
import { business } from '@aa/core';
import {
  handleEnquiry,
  resetRateLimit,
  normalisePhone,
  normaliseWebsite,
  normaliseEmail,
  containsSensitiveNumber,
  cleanLine,
  cleanText,
  verhoeffValid,
  RATE_LIMIT,
  LIMITS,
  MAX_BODY_BYTES
} from '../netlify/lib/enquiry.ts';
import type { Deps, LogEntry } from '../netlify/lib/enquiry.ts';
import { ENQUIRY_FIELDS } from '../src/lib/enquiry-fields.ts';

const SITE = 'https://aacreations.netlify.app';
const NOW = Date.UTC(2026, 11, 4, 10, 0, 0);
const NOTICE = business.notices.privacyNoticeVersion;

function validFields(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    form: 'contact',
    source_page: '/contact/',
    notice_version: NOTICE,
    started_at: String(NOW - 20_000),
    'bot-field': '',
    name: 'Priya Shah',
    email: 'priya@example.com',
    phone: '98765 43210',
    business: 'Shah Jewellers',
    website: 'shahjewellers.example',
    message: 'I need a catalogue website for my shop.',
    consent_service: 'yes',
    ...overrides
  };
}

function post(fields: Record<string, string>, opts: { json?: boolean; headers?: Record<string, string>; body?: string } = {}): Request {
  const headers: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
    origin: SITE,
    ...(opts.json === false ? {} : { accept: 'application/json' }),
    ...opts.headers
  };
  return new Request(`${SITE}/api/enquiry`, {
    method: 'POST',
    headers,
    body: opts.body ?? new URLSearchParams(fields).toString()
  });
}

function setup(extra: Partial<Deps> = {}) {
  const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('ok', { status: 200 }));
  const logs: LogEntry[] = [];
  const deps: Deps = {
    env: { URL: SITE },
    ip: '203.0.113.7',
    now: () => NOW,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    log: (e) => logs.push(e),
    ...extra
  };
  return { deps, fetchImpl, logs };
}

async function body(res: Response): Promise<{ ok: boolean; redirect?: string; message?: string; errors?: Record<string, string> }> {
  return (await res.json()) as { ok: boolean; redirect?: string; message?: string; errors?: Record<string, string> };
}

beforeEach(() => resetRateLimit());

describe('POST /api/enquiry', () => {
  it('accepts a valid submission and forwards the allow-listed fields to Netlify Forms', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields({ consent_marketing: 'yes' })), deps);
    expect(res.status).toBe(200);
    expect(await body(res)).toEqual({ ok: true, redirect: '/thanks/' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${SITE}/`);
    const sent = new URLSearchParams(String(init?.body));
    expect(sent.get('form-name')).toBe('enquiry');
    expect([...sent.keys()]).toEqual(['form-name', ...ENQUIRY_FIELDS]);
    expect(sent.get('name')).toBe('Priya Shah');
    expect(sent.get('phone')).toBe('+919876543210');
    expect(sent.get('email')).toBe('priya@example.com');
    expect(sent.get('website')).toBe('https://shahjewellers.example/');
    expect(sent.get('form')).toBe('contact');
    expect(sent.get('consent_service')).toBe('yes');
    expect(sent.get('consent_marketing')).toBe('yes');
    expect(sent.get('notice_version')).toBe(NOTICE);
    expect(sent.get('submitted_at')).toBe(new Date(NOW).toISOString());
    expect(sent.get('source_page')).toBe('/contact/');
    expect(sent.has('bot-field')).toBe(false);
    expect(sent.has('started_at')).toBe(false);
  });

  it('records marketing consent as "no" when the optional box is not ticked', async () => {
    const { deps, fetchImpl } = setup();
    await handleEnquiry(post(validFields()), deps);
    const sent = new URLSearchParams(String(fetchImpl.mock.calls[0]![1]?.body));
    expect(sent.get('consent_marketing')).toBe('no');
  });

  it('redirects with 303 to /thanks/ when JavaScript is off (no JSON Accept header)', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields(), { json: false }), deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/thanks/');
  });

  it('rejects a submission without the service consent', async () => {
    const { deps, fetchImpl } = setup();
    const fields = validFields();
    delete fields.consent_service;
    const res = await handleEnquiry(post(fields), deps);
    expect(res.status).toBe(422);
    const data = await body(res);
    expect(data.ok).toBe(false);
    expect(data.errors?.consent_service).toMatch(/consent/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('sends a no-JS rejection to the explanatory error page', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields({ consent_service: '' }), { json: false }), deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/enquiry-error/');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('silently drops a submission with the honeypot filled', async () => {
    const { deps, fetchImpl, logs } = setup();
    const res = await handleEnquiry(post(validFields({ 'bot-field': 'http://spam.example' })), deps);
    expect(res.status).toBe(200);
    expect((await body(res)).ok).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logs[0]?.outcome).toBe('spam_honeypot');
  });

  it('silently drops a form filled faster than a person could', async () => {
    const { deps, fetchImpl, logs } = setup();
    const res = await handleEnquiry(post(validFields({ started_at: String(NOW - 500) })), deps);
    expect(res.status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logs[0]?.outcome).toBe('spam_too_fast');
  });

  it('rejects a bad email address', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields({ email: 'priya@example' })), deps);
    expect(res.status).toBe(422);
    expect((await body(res)).errors?.email).toMatch(/email/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects an oversize message', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields({ message: 'a'.repeat(LIMITS.message + 1) })), deps);
    expect(res.status).toBe(422);
    expect((await body(res)).errors?.message).toBeTruthy();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects a body over the size limit before parsing it', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post({}, { body: `message=${'a'.repeat(MAX_BODY_BYTES + 10)}` }), deps);
    expect(res.status).toBe(413);
  });

  it('requires an email or a phone number', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields({ email: '', phone: '' })), deps);
    expect(res.status).toBe(422);
    expect((await body(res)).errors?.email).toMatch(/email address or a phone number/);
  });

  it('accepts phone only, or email only', async () => {
    const { deps, fetchImpl } = setup();
    expect((await handleEnquiry(post(validFields({ email: '' })), deps)).status).toBe(200);
    expect((await handleEnquiry(post(validFields({ phone: '' })), deps)).status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('requires business name and link for an audit request, but not a message', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields({ form: 'audit', business: '', website: '', message: '' })), deps);
    expect(res.status).toBe(422);
    const errors = (await body(res)).errors ?? {};
    expect(Object.keys(errors).sort()).toEqual(['business', 'website']);
    const ok = await handleEnquiry(post(validFields({ form: 'audit', website: '@shahjewellers', message: '' })), deps);
    expect(ok.status).toBe(200);
  });

  it('refuses messages containing ID, PAN, bank or card numbers', async () => {
    const { deps, fetchImpl } = setup();
    const aadhaarBase = '23412341234';
    const check = [...'0123456789'].find((d) => verhoeffValid(aadhaarBase + d))!;
    for (const message of [
      'My PAN is ABCPE1234F, please invoice me.',
      `Aadhaar ${aadhaarBase.slice(0, 4)} ${aadhaarBase.slice(4, 8)} ${aadhaarBase.slice(8)}${check}`,
      'Card 4111 1111 1111 1111 for the deposit',
      'Bank IFSC HDFC0001234 account 123'
    ]) {
      const res = await handleEnquiry(post(validFields({ message })), deps);
      expect(res.status, message).toBe(422);
      expect((await body(res)).errors?.message).toMatch(/PAN, bank or card/);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not mistake phone numbers or prices for sensitive numbers', () => {
    expect(containsSensitiveNumber('Call me on +91 98765 43210 or 919876543210.')).toBe(false);
    expect(containsSensitiveNumber('Budget around ₹19,999, maybe 24999.')).toBe(false);
    expect(containsSensitiveNumber('Order 12 pieces by 12-12-2026.')).toBe(false);
  });

  it('rejects a stale privacy notice version with 409', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields({ notice_version: '2020-01-01.v0' })), deps);
    expect(res.status).toBe(409);
  });

  it('rejects other content types', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields(), { headers: { 'content-type': 'application/json' }, body: '{"name":"x"}' }), deps);
    expect(res.status).toBe(415);
  });

  it('rejects methods other than POST', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(new Request(`${SITE}/api/enquiry`), deps);
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
  });

  it('rejects cross-site posts', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields(), { headers: { origin: 'https://evil.example' } }), deps);
    expect(res.status).toBe(403);
    const res2 = await handleEnquiry(post(validFields(), { headers: { 'sec-fetch-site': 'cross-site' } }), deps);
    expect(res2.status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rate-limits repeated attempts from one client (best effort)', async () => {
    const { deps } = setup();
    for (let i = 0; i < RATE_LIMIT.max; i++) {
      expect((await handleEnquiry(post(validFields()), deps)).status).toBe(200);
    }
    const res = await handleEnquiry(post(validFields()), deps);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
    const other = await handleEnquiry(post(validFields()), { ...deps, ip: '198.51.100.9' });
    expect(other.status).toBe(200);
  });

  it('returns 502 when Netlify Forms does not accept the forward', async () => {
    const failing = vi.fn(async () => new Response('nope', { status: 500 }));
    const { deps } = setup({ fetchImpl: failing as unknown as typeof fetch });
    const res = await handleEnquiry(post(validFields()), deps);
    expect(res.status).toBe(502);
    expect((await body(res)).ok).toBe(false);
  });

  it('checks Cloudflare Turnstile only when a secret is configured', async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      if (String(url).includes('turnstile')) return Response.json({ success: false });
      return new Response('ok');
    });
    const { deps } = setup({ env: { URL: SITE, TURNSTILE_SECRET_KEY: 'test-secret' }, fetchImpl: fetchImpl as unknown as typeof fetch });
    const res = await handleEnquiry(post(validFields({ 'cf-turnstile-response': 'token' })), deps);
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('challenges.cloudflare.com');
  });

  it('sets security headers on every response', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(validFields()), deps);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
  });

  it('never logs personal data', async () => {
    const { deps, logs } = setup();
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await handleEnquiry(post(validFields()), deps);
    await handleEnquiry(post(validFields({ email: 'bad@' })), deps);
    await handleEnquiry(post(validFields({ message: 'PAN ABCPE1234F' })), { ...deps, log: undefined });
    const out = JSON.stringify(logs) + JSON.stringify(spy.mock.calls);
    spy.mockRestore();
    for (const secret of ['Priya', 'priya@example.com', '98765', 'Shah', 'catalogue', 'ABCPE1234F', '203.0.113.7']) {
      expect(out).not.toContain(secret);
    }
    expect(logs.map((l) => l.outcome)).toEqual(['forwarded', 'invalid']);
    expect(Object.keys(logs[0]!).sort()).toEqual(['duration_ms', 'fn', 'outcome', 'status', 'ts']);
  });

  it('stores an empty request_type for enquiries, even if one is posted', async () => {
    const { deps, fetchImpl } = setup();
    await handleEnquiry(post(validFields({ request_type: 'erasure' })), deps);
    const sent = new URLSearchParams(String(fetchImpl.mock.calls[0]![1]?.body));
    expect(sent.get('request_type')).toBe('');
  });

  it('rejects an unknown form type', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(validFields({ form: 'newsletter' })), deps);
    expect(res.status).toBe(422);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('POST /api/enquiry: data-rights requests (form=data-request)', () => {
  function requestFields(overrides: Record<string, string> = {}): Record<string, string> {
    return {
      form: 'data-request',
      source_page: '/privacy/request/',
      notice_version: NOTICE,
      started_at: String(NOW - 20_000),
      'bot-field': '',
      request_type: 'access',
      name: 'Priya Shah',
      email: 'priya@example.com',
      phone: '',
      message: '',
      ...overrides
    };
  }

  it('accepts a valid request without consent boxes and records the request type', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(requestFields()), deps);
    expect(res.status).toBe(200);
    expect(await body(res)).toEqual({ ok: true, redirect: '/privacy/request/received/' });
    const sent = new URLSearchParams(String(fetchImpl.mock.calls[0]![1]?.body));
    expect([...sent.keys()]).toEqual(['form-name', ...ENQUIRY_FIELDS]);
    expect(sent.get('form')).toBe('data-request');
    expect(sent.get('request_type')).toBe('access');
    expect(sent.get('consent_service')).toBe('n/a');
    expect(sent.get('consent_marketing')).toBe('n/a');
    expect(sent.get('source_page')).toBe('/privacy/request/');
  });

  it('never drops a fast (autofilled) request, but still drops a filled honeypot', async () => {
    const { deps, fetchImpl, logs } = setup();
    const fast = await handleEnquiry(
      post(requestFields({ request_type: 'withdraw-consent', name: '', email: '', phone: '9876543210', started_at: String(NOW - 300) })),
      deps
    );
    expect(fast.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(logs[0]?.outcome).not.toBe('spam_too_fast');

    const bot = await handleEnquiry(post(requestFields({ 'bot-field': 'x' })), deps);
    expect(bot.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('redirects a no-JS request to the "request received" page', async () => {
    const { deps } = setup();
    const res = await handleEnquiry(post(requestFields(), { json: false }), deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/privacy/request/received/');
  });

  it('requires a known request type', async () => {
    const { deps, fetchImpl } = setup();
    for (const request_type of ['', 'delete-everything', 'ACCESS']) {
      const res = await handleEnquiry(post(requestFields({ request_type })), deps);
      expect(res.status, request_type).toBe(422);
      expect((await body(res)).errors?.request_type).toMatch(/choose/);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('accepts every documented request type', async () => {
    const { deps, fetchImpl } = setup();
    for (const request_type of ['access', 'correction', 'erasure', 'withdraw-consent', 'nominate', 'grievance']) {
      const res = await handleEnquiry(post(requestFields({ request_type, message: 'Details of my request.' })), { ...deps, ip: `198.51.100.${request_type.length}` });
      expect(res.status, request_type).toBe(200);
    }
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });

  it('needs details for correction, nomination and grievance requests', async () => {
    const { deps } = setup();
    for (const request_type of ['correction', 'nominate', 'grievance']) {
      const res = await handleEnquiry(post(requestFields({ request_type, message: '' })), { ...deps, ip: `192.0.2.${request_type.length}` });
      expect(res.status, request_type).toBe(422);
      expect((await body(res)).errors?.message).toMatch(/what the request is about/);
    }
  });

  it('needs an email or phone number and a name, except for withdrawing consent', async () => {
    const { deps } = setup();
    const noContact = await handleEnquiry(post(requestFields({ email: '', phone: '' })), deps);
    expect(noContact.status).toBe(422);
    expect((await body(noContact)).errors?.email).toBeTruthy();

    const noName = await handleEnquiry(post(requestFields({ name: '' })), deps);
    expect(noName.status).toBe(422);
    expect((await body(noName)).errors?.name).toBeTruthy();

    // One-step withdrawal of marketing consent: phone (or email) only.
    const withdraw = await handleEnquiry(
      post(requestFields({ request_type: 'withdraw-consent', name: '', email: '', phone: '+91 98765 43210', message: 'Please stop marketing messages.' })),
      deps
    );
    expect(withdraw.status).toBe(200);
  });

  it('still refuses ID numbers in the details', async () => {
    const { deps, fetchImpl } = setup();
    const res = await handleEnquiry(post(requestFields({ request_type: 'erasure', message: 'My PAN is ABCPE1234F' })), deps);
    expect(res.status).toBe(422);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('field normalisation', () => {
  it('strips control and bidi-override characters', () => {
    const rlo = String.fromCharCode(0x202e);
    const nul = String.fromCharCode(0);
    const ls = String.fromCharCode(0x2028);
    expect(cleanLine(`  Priya${rlo}  Shah${nul} `)).toBe('Priya Shah');
    const crlf = String.fromCharCode(13, 10);
    const lf = String.fromCharCode(10);
    expect(cleanText(`Line one${crlf}Line${ls} two`)).toBe(`Line one${lf}Line two`);
  });

  it('normalises Indian and international phone numbers', () => {
    expect(normalisePhone('98765 43210')).toBe('+919876543210');
    expect(normalisePhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalisePhone('098765 43210')).toBe('+919876543210');
    expect(normalisePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalisePhone('12345')).toBeNull();
    expect(normalisePhone('98765abc10')).toBeNull();
    expect(normalisePhone('+91 98765 4321')).toBeNull();
  });

  it('turns websites and Instagram handles into safe http(s) URLs', () => {
    expect(normaliseWebsite('shop.in')).toBe('https://shop.in/');
    expect(normaliseWebsite('@my.shop_1')).toBe('https://www.instagram.com/my.shop_1/');
    expect(normaliseWebsite('instagram.com/myshop')).toBe('https://instagram.com/myshop');
    expect(normaliseWebsite('javascript:alert(1)')).toBeNull();
    expect(normaliseWebsite('https://user:pass@shop.in')).toBeNull();
    expect(normaliseWebsite('localhost')).toBeNull();
  });

  it('validates email addresses', () => {
    expect(normaliseEmail('Priya@Example.COM')).toBe('Priya@example.com');
    expect(normaliseEmail('a@b')).toBeNull();
    expect(normaliseEmail('a b@c.com')).toBeNull();
  });
});
