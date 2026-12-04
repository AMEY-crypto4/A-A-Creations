// Handler behind POST /api/enquiry (netlify/functions/enquiry.ts is the thin entry point). It takes
// enquiries (form=contact), audit requests (form=audit) and data-rights requests (form=data-request).
//
// What it does, in order:
//   1. Accepts only POST with an application/x-www-form-urlencoded body of at most 16 KB.
//   2. Rejects cross-site posts (Origin / Sec-Fetch-Site checks).
//   3. Best-effort, in-memory rate limit per client IP (hashed, never stored raw). Each function
//      instance keeps its own counters and they reset on a cold start, so this only slows down
//      casual abuse; it is not a guarantee (see docs/COMPLIANCE.md).
//   4. Spam traps: a honeypot field and a minimum fill time (enquiries only, not data-rights
//      requests). Trapped posts get a normal-looking success response and are dropped.
//   5. Optional Cloudflare Turnstile check, only when TURNSTILE_SECRET_KEY is set (off by default).
//   6. Validates every field (types, lengths, formats) and refuses messages that contain ID, PAN,
//      bank or card numbers, which we never want to receive.
//   7. Adds the consent record (consent_service, consent_marketing, notice_version, submitted_at,
//      source_page) and forwards the allow-listed fields to Netlify Forms as form "enquiry".
//
// Responses: JSON when the request asked for it (the fetch() path), otherwise a 303 redirect to
// /thanks/ or /enquiry-error/ so the form also works with JavaScript off.
// Logging: one allow-listed JSON line per request (outcome, status, error codes, duration). Never
// names, emails, phone numbers, messages, IPs or user agents.
import { createHash } from 'node:crypto';
import { business } from '@aa/core/content';
import {
  ENQUIRY_FIELDS,
  FORM_TYPES,
  HONEYPOT_FIELD,
  NETLIFY_FORM_NAME,
  REQUEST_TYPES,
  REQUEST_TYPES_NEEDING_DETAILS,
  SUCCESS_PATHS
} from '../../src/lib/enquiry-fields.ts';
import type { EnquiryField, FormType, RequestType } from '../../src/lib/enquiry-fields.ts';

export const MAX_BODY_BYTES = 16 * 1024;
export const MIN_FILL_MS = 2500;
export const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 } as const;
export const LIMITS = { name: 80, email: 254, phone: 20, business: 120, website: 300, message: 2000 } as const;
export const THANKS_PATH = '/thanks/';
export const ERROR_PATH = '/enquiry-error/';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const FORWARD_TIMEOUT_MS = 8000;

export interface EnquiryEnv {
  URL?: string;
  DEPLOY_PRIME_URL?: string;
  DEPLOY_URL?: string;
  TURNSTILE_SECRET_KEY?: string;
  RATE_LIMIT_SALT?: string;
}

export interface LogEntry {
  ts: string;
  fn: 'enquiry';
  outcome: string;
  status: number;
  error_codes?: string[];
  duration_ms: number;
}

export interface Deps {
  env: EnquiryEnv;
  /** Client IP, used only (hashed) for the rate limit. */
  ip?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  log?: (entry: LogEntry) => void;
}

export type EnquiryRecord = Record<EnquiryField, string>;

export type FieldErrors = Partial<Record<string, string>>;

/** Human-readable messages, keyed by error code. Field names match the form inputs. */
export const MESSAGES = {
  name: 'Please enter your name (2 to 80 characters).',
  email: 'Please check your email address.',
  phone: 'Please check your phone number (with country code if outside India).',
  contact: 'Please give an email address or a phone number so we can reply.',
  business: 'Please enter your business name (up to 120 characters).',
  website: 'Please enter a website or Instagram link, for example yourshop.in or @yourshop.',
  message: 'Please write a short message (up to 2,000 characters).',
  details: 'Please tell us what the request is about (up to 2,000 characters).',
  request_type: 'Please choose what you would like us to do.',
  consent: 'Please tick the consent box so we can reply to you.',
  form: 'Something was wrong with the form. Please reload the page and try again.',
  sensitive: 'Please remove ID, PAN, bank or card numbers from your message. We never need them.',
  notice: 'Our privacy notice was updated since this page loaded. Please reload the page and send the form again.',
  rate: 'Too many attempts in a short time. Please wait a few minutes and try again.',
  captcha: 'We could not confirm you are human. Please reload the page and try again.',
  forward: `We couldn't send your message. Please try again, or email ${business.contact.email} or WhatsApp ${business.contact.phoneDisplay}.`,
  origin: 'This form can only be sent from our own website.',
  type: 'Unsupported request format.',
  size: 'The form was too large to send.',
  method: 'Method not allowed.'
} as const;

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin'
};

/* ------------------------------------------------------------------ */
/* Rate limit (best effort, per function instance)                     */
/* ------------------------------------------------------------------ */

const hits = new Map<string, number[]>();
const MAX_TRACKED = 5000;

export function resetRateLimit(): void {
  hits.clear();
}

function rateKey(ip: string, salt: string): string {
  return createHash('sha256').update(`${salt}|${ip}`).digest('hex').slice(0, 32);
}

/** Records one attempt and returns false when the client is over the limit. */
function allowAttempt(ip: string, salt: string, now: number): boolean {
  if (!ip) return true;
  const key = rateKey(ip, salt);
  const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
  recent.push(now);
  hits.delete(key);
  hits.set(key, recent);
  if (hits.size > MAX_TRACKED) {
    const oldest = hits.keys().next().value;
    if (oldest !== undefined) hits.delete(oldest);
  }
  return recent.length <= RATE_LIMIT.max;
}

/* ------------------------------------------------------------------ */
/* Field cleaning and validation                                       */
/* ------------------------------------------------------------------ */

// C0 controls except tab/newline/carriage return, DEL, bidi overrides and line/paragraph separators.
const CONTROL_CHARS = new RegExp(
  `[\x00-\x08\x0B\x0C\x0E-\x1F\x7F${String.fromCharCode(0x202a)}-${String.fromCharCode(0x202e)}${String.fromCharCode(0x2066)}-${String.fromCharCode(0x2069)}${String.fromCharCode(0x2028, 0x2029)}]`,
  'g'
);

/** One line of text: control characters removed, whitespace collapsed, trimmed. */
export function cleanLine(value: string): string {
  return value.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
}

/** Multi-line text: control characters removed, line endings normalised, trimmed. */
export function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@(?=.{4,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

/** Returns the email with its domain lower-cased, or null when invalid. */
export function normaliseEmail(value: string): string | null {
  const v = value.trim();
  if (v.length > LIMITS.email || !EMAIL_RE.test(v)) return null;
  const at = v.lastIndexOf('@');
  return `${v.slice(0, at)}@${v.slice(at + 1).toLowerCase()}`;
}

/** Returns an E.164-style number (+919876543210), or null when it does not look like a phone number. */
export function normalisePhone(value: string): string | null {
  const v = value.trim();
  if (v.length > LIMITS.phone || !/^[0-9+()\-. ]+$/.test(v)) return null;
  if (v.indexOf('+') > 0 || (v.match(/\+/g) ?? []).length > 1) return null;
  const digits = v.replace(/\D/g, '');
  let e164: string;
  if (v.startsWith('+')) e164 = `+${digits}`;
  else if (digits.startsWith('00')) e164 = `+${digits.slice(2)}`;
  else if (digits.length === 10) e164 = `+91${digits}`;
  else if (digits.length === 11 && digits.startsWith('0')) e164 = `+91${digits.slice(1)}`;
  else if (digits.length === 12 && digits.startsWith('91')) e164 = `+${digits}`;
  else return null;
  const n = e164.length - 1;
  if (n < 8 || n > 15 || e164.startsWith('+0')) return null;
  if (e164.startsWith('+91') && n !== 12) return null;
  return e164;
}

const HANDLE_RE = /^@([A-Za-z0-9._]{1,30})$/;
const HOST_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Website or Instagram link as an https/http URL string, or null. "@handle" becomes an Instagram
 * URL; a bare domain gets https://. The URL is stored as text and never fetched by us.
 */
export function normaliseWebsite(value: string): string | null {
  const v = value.trim();
  if (!v || v.length > LIMITS.website || /\s/.test(v)) return null;
  const handle = HANDLE_RE.exec(v);
  if (handle) return `https://www.instagram.com/${handle[1]}/`;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  if (!HOST_RE.test(url.hostname)) return null;
  const out = url.toString();
  return out.length > LIMITS.website ? null : out;
}

/* Sensitive-number detection: we never want Aadhaar, PAN, IFSC/bank or card numbers in an enquiry. */

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

export function verhoeffValid(digits: string): boolean {
  let c = 0;
  const rev = digits.split('').reverse();
  for (let i = 0; i < rev.length; i++) {
    const d = Number(rev[i]);
    c = VERHOEFF_D[c]![VERHOEFF_P[i % 8]![d]!]!;
  }
  return c === 0;
}

export function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** True when the text appears to contain an Aadhaar, PAN, IFSC or payment card number. */
export function containsSensitiveNumber(text: string): boolean {
  if (!text) return false;
  // PAN: AAAAA9999A. IFSC: AAAA0XXXXXX. Upper-case only, as issued.
  if (/\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/.test(text)) return true;
  if (/\b[A-Z]{4}0[A-Z0-9]{6}\b/.test(text)) return true;
  // Aadhaar: 12 digits (first 2-9), optionally grouped 4-4-4, valid Verhoeff checksum.
  for (const m of text.matchAll(/(?<![\d+])(\d{4})[ -]?(\d{4})[ -]?(\d{4})(?!\d)/g)) {
    const digits = `${m[1]}${m[2]}${m[3]}`;
    if (/^[2-9]/.test(digits) && !/^91[6-9]/.test(digits) && verhoeffValid(digits)) return true;
  }
  // Payment cards: 13 to 19 digits, optionally separated by spaces or hyphens, valid Luhn checksum.
  for (const m of text.matchAll(/(?<![\d+])\d(?:[ -]?\d){12,18}(?!\d)/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhnValid(digits)) return true;
  }
  return false;
}

export interface ValidationResult {
  ok: boolean;
  errors: FieldErrors;
  codes: string[];
  formType?: FormType;
  record?: EnquiryRecord;
}

/** Validates and normalises a submission. `now` is used for submitted_at. */
export function validateEnquiry(params: URLSearchParams, now: Date): ValidationResult {
  const get = (k: string) => params.get(k) ?? '';
  const errors: FieldErrors = {};
  const codes: string[] = [];
  const fail = (field: string, code: keyof typeof MESSAGES) => {
    if (!errors[field]) errors[field] = MESSAGES[code];
    if (!codes.includes(code)) codes.push(code);
  };

  const formRaw = get('form');
  const formType = (FORM_TYPES as readonly string[]).includes(formRaw) ? (formRaw as FormType) : null;
  if (!formType) fail('form', 'form');
  const audit = formType === 'audit';
  const dataRequest = formType === 'data-request';

  // Data-rights requests (form=data-request) carry a request type; enquiries never do.
  const requestRaw = get('request_type');
  let requestType: RequestType | '' = '';
  if (dataRequest) {
    if ((REQUEST_TYPES as readonly string[]).includes(requestRaw)) requestType = requestRaw as RequestType;
    else fail('request_type', 'request_type');
  }
  // Withdrawing consent must be as easy as giving it: a phone number or email is enough.
  const nameOptional = requestType === 'withdraw-consent';

  const name = cleanLine(get('name'));
  if ((name.length < 2 && !(nameOptional && name.length === 0)) || name.length > LIMITS.name) fail('name', 'name');

  const emailRaw = cleanLine(get('email'));
  let email = '';
  if (emailRaw) {
    const e = normaliseEmail(emailRaw);
    if (e) email = e;
    else fail('email', 'email');
  }

  const phoneRaw = cleanLine(get('phone'));
  let phone = '';
  if (phoneRaw) {
    const p = normalisePhone(phoneRaw);
    if (p) phone = p;
    else fail('phone', 'phone');
  }
  if (!emailRaw && !phoneRaw) fail('email', 'contact');

  const businessName = cleanLine(get('business'));
  if (businessName.length > LIMITS.business || (audit && businessName.length < 2)) fail('business', 'business');

  const websiteRaw = cleanLine(get('website'));
  let website = '';
  if (websiteRaw) {
    const w = normaliseWebsite(websiteRaw);
    if (w) website = w;
    else fail('website', 'website');
  } else if (audit) fail('website', 'website');

  const message = cleanText(get('message'));
  if (dataRequest) {
    const needsDetails = requestType !== '' && REQUEST_TYPES_NEEDING_DETAILS.includes(requestType);
    if (message.length > LIMITS.message || (needsDetails && message.length < 5)) fail('message', 'details');
  } else if (message.length > LIMITS.message || (!audit && message.length < 5)) fail('message', 'message');

  // Enquiries need the service consent box. Rights requests are handled because the law requires
  // it, not on consent, so their consent columns are recorded as "n/a".
  let consentService = 'n/a';
  let consentMarketing = 'n/a';
  if (!dataRequest) {
    const consent = get('consent_service');
    if (consent !== 'yes' && consent !== 'on') fail('consent_service', 'consent');
    consentService = 'yes';
    const marketing = get('consent_marketing');
    consentMarketing = marketing === 'yes' || marketing === 'on' ? 'yes' : 'no';
  }

  const noticeVersion = business.notices.privacyNoticeVersion;
  if (get('notice_version') !== noticeVersion) fail('notice_version', 'notice');

  if (!codes.includes('message') && [name, businessName, message].some((t) => containsSensitiveNumber(t))) {
    fail('message', 'sensitive');
  }

  const sourceRaw = get('source_page');
  const sourcePage = /^\/[a-z0-9\-/]{0,99}$/.test(sourceRaw) ? sourceRaw : '/';

  if (codes.length || !formType) return { ok: false, errors, codes };

  return {
    ok: true,
    errors,
    codes,
    formType,
    record: {
      name,
      phone,
      email,
      business: businessName,
      website,
      message,
      form: formType,
      request_type: requestType,
      consent_service: consentService,
      consent_marketing: consentMarketing,
      notice_version: noticeVersion,
      submitted_at: now.toISOString(),
      source_page: sourcePage
    }
  };
}

/* ------------------------------------------------------------------ */
/* Request handling                                                    */
/* ------------------------------------------------------------------ */

function allowedOrigins(req: Request, env: EnquiryEnv): Set<string> {
  const set = new Set<string>();
  for (const u of [env.URL, env.DEPLOY_PRIME_URL, env.DEPLOY_URL, business.site.url, req.url]) {
    if (!u) continue;
    try {
      set.add(new URL(u).origin);
    } catch {
      /* ignore malformed values */
    }
  }
  return set;
}

function isSameSite(req: Request, env: EnquiryEnv): boolean {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true;
  if (origin === 'null') return false;
  return allowedOrigins(req, env).has(origin);
}

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...extra }
  });
}

function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { ...SECURITY_HEADERS, Location: location } });
}

function text(status: number, body: string, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...extra } });
}

async function verifyTurnstile(secret: string, token: string, ip: string, fetchImpl: typeof fetch): Promise<boolean> {
  if (!token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set('remoteip', ip);
  try {
    const res = await fetchImpl(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS)
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

/** URL-encoded body for Netlify Forms: form-name plus the allow-listed fields, in CSV column order. */
export function netlifyFormBody(record: EnquiryRecord): string {
  const body = new URLSearchParams();
  body.set('form-name', NETLIFY_FORM_NAME);
  for (const field of ENQUIRY_FIELDS) body.set(field, record[field]);
  return body.toString();
}

export async function handleEnquiry(req: Request, deps: Deps): Promise<Response> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const log =
    deps.log ??
    ((entry: LogEntry) => {
      console.log(JSON.stringify(entry));
    });
  const wantsJson = (req.headers.get('accept') ?? '').includes('application/json');

  const finish = (res: Response, outcome: string, codes: string[] = []): Response => {
    const entry: LogEntry = {
      ts: new Date(now()).toISOString(),
      fn: 'enquiry',
      outcome,
      status: res.status,
      duration_ms: Math.max(0, now() - started)
    };
    if (codes.length) entry.error_codes = codes;
    log(entry);
    return res;
  };

  /** Request-level error: JSON for fetch(), otherwise the explanatory error page (405 stays plain). */
  const fail = (status: number, code: keyof typeof MESSAGES, extra: Record<string, string> = {}): Response => {
    if (wantsJson) return finish(json(status, { ok: false, message: MESSAGES[code] }, extra), 'rejected', [code]);
    if (status === 405) return finish(text(status, MESSAGES.method, extra), 'rejected', [code]);
    return finish(redirect(ERROR_PATH), 'rejected', [code]);
  };

  if (req.method !== 'POST') return fail(405, 'method', { Allow: 'POST' });

  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.startsWith('application/x-www-form-urlencoded')) return fail(415, 'type');

  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return fail(413, 'size');

  if (!isSameSite(req, deps.env)) return fail(403, 'origin');

  if (!allowAttempt(deps.ip ?? '', deps.env.RATE_LIMIT_SALT ?? 'aa-enquiry', now())) {
    return fail(429, 'rate', { 'Retry-After': String(Math.ceil(RATE_LIMIT.windowMs / 1000)) });
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return fail(400, 'form');
  }
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return fail(413, 'size');
  const params = new URLSearchParams(raw);

  const formField = params.get('form') ?? '';
  const successPath = (FORM_TYPES as readonly string[]).includes(formField) ? SUCCESS_PATHS[formField as FormType] : THANKS_PATH;
  const success = (outcome: string): Response =>
    finish(wantsJson ? json(200, { ok: true, redirect: successPath }) : redirect(successPath), outcome);

  // Spam traps: answer like a success so bots learn nothing, and drop the submission.
  if ((params.get(HONEYPOT_FIELD) ?? '').trim() !== '') return success('spam_honeypot');
  const startedAt = Number(params.get('started_at') ?? '');
  // Data-rights requests skip the fill-time trap: a one-field withdrawal filled by autofill can be
  // faster than a human typing, and silently dropping a legal request is worse than a little spam.
  const minFill = formField === 'data-request' ? 0 : MIN_FILL_MS;
  if (Number.isFinite(startedAt) && startedAt > 0 && now() - startedAt < minFill) return success('spam_too_fast');

  const secret = deps.env.TURNSTILE_SECRET_KEY;
  if (secret) {
    const human = await verifyTurnstile(secret, params.get('cf-turnstile-response') ?? '', deps.ip ?? '', fetchImpl);
    if (!human) return fail(403, 'captcha');
  }

  const result = validateEnquiry(params, new Date(now()));
  if (!result.ok || !result.record) {
    const status = result.codes.includes('notice') ? 409 : 422;
    if (wantsJson) {
      return finish(json(status, { ok: false, message: MESSAGES.form, errors: result.errors }), 'invalid', result.codes);
    }
    return finish(redirect(ERROR_PATH), 'invalid', result.codes);
  }

  const target = `${(deps.env.URL || new URL(req.url).origin).replace(/\/+$/, '')}/`;
  try {
    const res = await fetchImpl(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/html' },
      body: netlifyFormBody(result.record),
      redirect: 'manual',
      signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS)
    });
    // Netlify Forms answers a successful submission with 200 (or a redirect to its success page).
    if (res.status >= 400) return fail(502, 'forward');
  } catch {
    return fail(502, 'forward');
  }
  return success('forwarded');
}
