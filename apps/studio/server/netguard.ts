// Outbound fetch guard for the website audit (SSRF protection). The owner types or imports any URL, so every
// request Studio makes on its behalf goes through safeFetch():
//   - http and https only, default ports 80 and 443 only, no user:password@ in the URL;
//   - the host name is resolved once, and EVERY address must be public (no private, loopback, link-local,
//     CGNAT, multicast, documentation or reserved ranges, IPv4 or IPv6, including IPv4-mapped IPv6); the
//     connection is then pinned to those checked addresses, so DNS cannot change in between (rebinding);
//   - redirects are followed by hand (at most 5) and each hop is checked again from scratch;
//   - 10 s overall deadline, 2 MB body cap (after decompression), no cookies, no auth, a generic User-Agent.
// The only switch is STUDIO_AUDIT_TEST_ALLOW: an exact list of loopback host:port pairs for automated tests
// (e.g. "127.0.0.1:4393"). Anything else in that variable is ignored. It is documented as test-only.
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import type { IncomingMessage } from 'node:http';

export const AUDIT_USER_AGENT = 'AAStudio/1.0 (website audit)';
export const MAX_REDIRECTS = 5;
export const MAX_BODY_BYTES = 2 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 10_000;

export type GuardCode = 'bad_url' | 'blocked' | 'dns' | 'timeout' | 'too_many_redirects' | 'network' | 'tls' | 'robots';

export class GuardError extends Error {
  code: GuardCode;
  constructor(code: GuardCode, message: string) {
    super(message);
    this.code = code;
  }
}

// ------------------------------------------------------------------------------------------- addresses

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** CIDR blocks that are never a public website. */
const V4_BLOCKED: Array<[string, number, string]> = [
  ['0.0.0.0', 8, 'this-network'],
  ['10.0.0.0', 8, 'private'],
  ['100.64.0.0', 10, 'carrier-grade NAT'],
  ['127.0.0.0', 8, 'loopback'],
  ['169.254.0.0', 16, 'link-local'],
  ['172.16.0.0', 12, 'private'],
  ['192.0.0.0', 24, 'reserved'],
  ['192.0.2.0', 24, 'documentation'],
  ['192.88.99.0', 24, 'reserved'],
  ['192.168.0.0', 16, 'private'],
  ['198.18.0.0', 15, 'benchmarking'],
  ['198.51.100.0', 24, 'documentation'],
  ['203.0.113.0', 24, 'documentation'],
  ['224.0.0.0', 4, 'multicast'],
  ['240.0.0.0', 4, 'reserved']
];

function v4Reason(ip: string): string | null {
  const n = ipv4ToInt(ip);
  if (n === null) return 'not an address';
  for (const [base, bits, reason] of V4_BLOCKED) {
    const b = ipv4ToInt(base) as number;
    const size = 2 ** (32 - bits);
    if (n >= b && n < b + size) return reason;
  }
  return null;
}

/** Expands an IPv6 address into 8 16-bit groups (accepts "::", an embedded dotted IPv4 tail and a %zone). */
export function parseIPv6(raw: string): number[] | null {
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  const zone = ip.indexOf('%');
  if (zone >= 0) ip = ip.slice(0, zone);
  if (isIP(ip) !== 6) return null;
  let tail: number[] = [];
  const lastColon = ip.lastIndexOf(':');
  const last = ip.slice(lastColon + 1);
  if (last.includes('.')) {
    const n = ipv4ToInt(last);
    if (n === null) return null;
    tail = [Math.floor(n / 65536), n % 65536];
    ip = `${ip.slice(0, lastColon + 1)}0:0`;
  }
  const [head = '', rest] = ip.split('::');
  const parse = (s: string) => (s ? s.split(':').map((g) => parseInt(g, 16)) : []);
  const h = parse(head);
  const r = rest === undefined ? [] : parse(rest);
  const groups = rest === undefined ? h : [...h, ...new Array(8 - h.length - r.length).fill(0), ...r];
  if (groups.length !== 8 || groups.some((g) => !Number.isInteger(g) || g < 0 || g > 0xffff)) return null;
  if (tail.length) {
    groups[6] = tail[0] as number;
    groups[7] = tail[1] as number;
  }
  return groups;
}

function v4FromGroups(hi: number, lo: number): string {
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
}

function v6Reason(ip: string): string | null {
  const g = parseIPv6(ip);
  if (!g) return 'not an address';
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, x = 0, y = 0] = g;
  const zeroTo = (k: number) => g.slice(0, k).every((v) => v === 0);
  if (zeroTo(8)) return 'unspecified';
  if (zeroTo(7) && y === 1) return 'loopback';
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 address inside.
  if (zeroTo(5) && f === 0xffff) return v4Reason(v4FromGroups(x, y));
  if (zeroTo(6)) return 'IPv4-compatible (deprecated)';
  // NAT64 well-known prefix 64:ff9b::/96 carries an IPv4 address too.
  if (a === 0x64 && b === 0xff9b && c === 0 && d === 0 && e === 0 && f === 0) return v4Reason(v4FromGroups(x, y));
  if (a === 0x64 && b === 0xff9b && c === 1) return 'local NAT64';
  if ((a & 0xfe00) === 0xfc00) return 'unique local (private)';
  if ((a & 0xffc0) === 0xfe80) return 'link-local';
  if ((a & 0xffc0) === 0xfec0) return 'site-local (deprecated)';
  if ((a & 0xff00) === 0xff00) return 'multicast';
  if (a === 0x0100 && b === 0 && c === 0 && d === 0) return 'discard';
  if (a === 0x2001 && b < 0x0200) return 'IETF special (Teredo, benchmarking, ORCHID)';
  if (a === 0x2001 && b === 0x0db8) return 'documentation';
  if (a === 0x2002) return '6to4 (carries an IPv4 address)';
  if (a === 0x3fff && b < 0x1000) return 'documentation';
  if (a === 0x5f00) return 'segment routing';
  // Only global unicast (2000::/3) is a public website address.
  if ((a & 0xe000) !== 0x2000) return 'reserved';
  return null;
}

/** Why an address may not be fetched, or null when it is a public address. */
export function blockedReason(ip: string): string | null {
  const bare = ip.startsWith('[') && ip.endsWith(']') ? ip.slice(1, -1) : ip;
  const family = isIP(bare.split('%')[0] ?? '');
  if (family === 4) return v4Reason(bare);
  if (family === 6) return v6Reason(bare);
  return 'not an address';
}

// ------------------------------------------------------------------------------------------- URL checks

export type LookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: LookupFn = async (hostname) => (await dnsLookup(hostname, { all: true, verbatim: true })) as LookupAddress[];

/**
 * Exact loopback host:port pairs from STUDIO_AUDIT_TEST_ALLOW (tests only). Read on every call, so it can
 * never be turned on by anything except the process environment.
 */
export function testAllowList(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const out = new Set<string>();
  for (const part of (env.STUDIO_AUDIT_TEST_ALLOW ?? '').split(',')) {
    const s = part.trim().toLowerCase();
    if (/^(127\.0\.0\.1|\[::1\]):\d{1,5}$/.test(s)) out.add(s);
  }
  return out;
}

export interface GuardOptions {
  lookup?: LookupFn;
  /** Overrides the environment allow-list (tests). */
  allow?: Set<string>;
}

export interface CheckedTarget {
  url: URL;
  /** Addresses the connection may use (empty for an IP literal or an allow-listed test host). */
  addresses: Array<{ address: string; family: number }>;
}

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|intranet|lan|home\.arpa|corp|localdomain)$/i;

/** Parses and checks a URL. Throws GuardError('bad_url' | 'blocked' | 'dns'). */
export async function checkUrl(raw: string | URL, opts: GuardOptions = {}): Promise<CheckedTarget> {
  let url: URL;
  try {
    url = raw instanceof URL ? new URL(raw.href) : new URL(raw);
  } catch {
    throw new GuardError('bad_url', 'That is not a valid web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new GuardError('bad_url', 'Only http and https addresses can be checked.');
  if (url.username || url.password) throw new GuardError('bad_url', 'Addresses with a user name or password are not checked.');
  const host = url.hostname.toLowerCase();
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  const allow = opts.allow ?? testAllowList();
  if (allow.has(`${host}:${port}`)) return { url, addresses: [] };
  if (port !== '80' && port !== '443') throw new GuardError('blocked', 'Only the normal web ports (80 and 443) are checked.');
  if (!host) throw new GuardError('bad_url', 'That address has no host name.');
  const literal = host.startsWith('[') ? host.slice(1, -1) : host;
  if (isIP(literal)) {
    const reason = blockedReason(literal);
    if (reason) throw new GuardError('blocked', `That address is not a public website (${reason}).`);
    return { url, addresses: [] };
  }
  if (BLOCKED_NAMES.test(host) || !host.includes('.')) throw new GuardError('blocked', 'That is a local or internal name, not a public website.');
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await (opts.lookup ?? defaultLookup)(host);
  } catch {
    throw new GuardError('dns', 'The domain name does not exist or could not be looked up.');
  }
  if (!addresses.length) throw new GuardError('dns', 'The domain name has no address.');
  for (const a of addresses) {
    const reason = blockedReason(a.address);
    if (reason) throw new GuardError('blocked', `The domain points to an address that is not a public website (${reason}).`);
  }
  return { url, addresses };
}

// ------------------------------------------------------------------------------------------- fetching

export interface SafeFetchOptions extends GuardOptions {
  /** Overall deadline for the whole redirect chain (default 10 s). */
  timeoutMs?: number;
  /** Body cap after decompression (default 2 MB). The rest is not read; truncated is set. */
  maxBytes?: number;
  maxRedirects?: number;
  /** false: return the 3xx response itself (used to see whether http:// redirects to https://). */
  followRedirects?: boolean;
  /** Read the status and headers only. */
  headersOnly?: boolean;
  accept?: string;
  /** Called before each hop is requested (robots.txt check). Throw to stop. */
  beforeHop?: (url: URL) => Promise<void>;
}

export interface Hop {
  url: string;
  status: number;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  truncated: boolean;
  /** Bytes on the wire (compressed size) and after decoding. */
  encodedBytes: number;
  decodedBytes: number;
  contentEncoding: string;
  /** Time to the first byte of the final response, and the whole final request. */
  ttfbMs: number;
  totalMs: number;
  /** Redirect hops before the final response. */
  redirects: Hop[];
}

function flatHeaders(res: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(res.headers)) {
    if (v === undefined) continue;
    out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  return out;
}

const TLS_CODES = /CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME|EPROTO/i;

interface OneResult {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  truncated: boolean;
  encodedBytes: number;
  decodedBytes: number;
  ttfbMs: number;
  totalMs: number;
}

function requestOnce(target: CheckedTarget, opts: { deadline: number; maxBytes: number; headersOnly: boolean; follow: boolean; accept: string }): Promise<OneResult> {
  const { url, addresses } = target;
  const isHttps = url.protocol === 'https:';
  const host = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : url.hostname;
  // Pin the connection to the addresses that were checked (no second DNS lookup, so no rebinding).
  const lookup = addresses.length
    ? (_hostname: string, options: { all?: boolean }, cb: (...args: unknown[]) => void) => {
        if (options?.all) cb(null, addresses);
        else cb(null, (addresses[0] as { address: string }).address, (addresses[0] as { family: number }).family);
      }
    : undefined;
  const remaining = Math.max(1, opts.deadline - Date.now());
  return new Promise<OneResult>((resolve, reject) => {
    const started = Date.now();
    let settled = false;
    const fail = (err: GuardError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.destroy();
      reject(err);
    };
    const req = (isHttps ? https : http).request({
      protocol: url.protocol,
      hostname: host,
      port: url.port || (isHttps ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      agent: false,
      ...(lookup ? { lookup: lookup as never } : {}),
      ...(isHttps && !isIP(host) ? { servername: host } : {}),
      // Only these headers: never cookies or credentials.
      headers: {
        'User-Agent': AUDIT_USER_AGENT,
        Accept: opts.accept,
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept-Language': 'en-IN,en;q=0.8',
        Connection: 'close'
      }
    });
    const timer = setTimeout(() => fail(new GuardError('timeout', 'The website took longer than 10 seconds to answer.')), remaining);
    req.on('error', (err: NodeJS.ErrnoException) => {
      const code = String(err.code ?? '');
      if (TLS_CODES.test(code) || TLS_CODES.test(err.message)) fail(new GuardError('tls', `The website's HTTPS certificate is not valid (${code || 'TLS error'}).`));
      else if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') fail(new GuardError('dns', 'The domain name could not be looked up.'));
      else fail(new GuardError('network', `The website could not be reached (${code || 'connection error'}).`));
    });
    req.on('response', (res) => {
      const ttfbMs = Date.now() - started;
      const headers = flatHeaders(res);
      const status = res.statusCode ?? 0;
      // A redirect that will be followed: its body is never read.
      if (opts.headersOnly || opts.maxBytes <= 0 || (opts.follow && isRedirect(status) && !!headers.location)) {
        settled = true;
        clearTimeout(timer);
        res.destroy();
        req.destroy();
        resolve({ status, headers, body: Buffer.alloc(0), truncated: false, encodedBytes: 0, decodedBytes: 0, ttfbMs, totalMs: ttfbMs });
        return;
      }
      const encoding = (headers['content-encoding'] ?? '').trim().toLowerCase();
      let decoder: zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | null = null;
      if (encoding === 'gzip' || encoding === 'x-gzip') decoder = zlib.createGunzip();
      else if (encoding === 'deflate') decoder = zlib.createInflate();
      else if (encoding === 'br') decoder = zlib.createBrotliDecompress();
      const chunks: Buffer[] = [];
      let decoded = 0;
      let encoded = 0;
      let truncated = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ status, headers, body: Buffer.concat(chunks), truncated, encodedBytes: encoded, decodedBytes: decoded, ttfbMs, totalMs: Date.now() - started });
        res.destroy();
        req.destroy();
      };
      const take = (chunk: Buffer) => {
        if (settled) return;
        const room = opts.maxBytes - decoded;
        if (chunk.length >= room) {
          if (room > 0) chunks.push(chunk.subarray(0, room));
          decoded += Math.max(room, 0);
          truncated = true;
          finish();
          return;
        }
        chunks.push(chunk);
        decoded += chunk.length;
      };
      res.on('data', (c: Buffer) => {
        encoded += c.length;
        // A compressed body larger than the cap is not worth decoding either.
        if (encoded > opts.maxBytes * 4) {
          truncated = true;
          finish();
          return;
        }
        if (decoder) decoder.write(c);
        else take(c);
      });
      res.on('error', () => fail(new GuardError('network', 'The connection dropped while reading the page.')));
      if (decoder) {
        decoder.on('data', take);
        decoder.on('error', () => fail(new GuardError('network', 'The page could not be decompressed.')));
        decoder.on('end', finish);
        res.on('end', () => decoder?.end());
      } else {
        res.on('end', finish);
      }
    });
    req.end();
  });
}

/** Fetches a URL through the guard, following and re-checking redirects by hand. */
export async function safeFetch(raw: string | URL, opts: SafeFetchOptions = {}): Promise<SafeResponse> {
  const deadline = Date.now() + (opts.timeoutMs ?? FETCH_TIMEOUT_MS);
  const maxRedirects = opts.maxRedirects ?? MAX_REDIRECTS;
  const redirects: Hop[] = [];
  let current: string | URL = raw;
  for (;;) {
    const target = await withDeadline(checkUrl(current, opts), deadline);
    if (opts.beforeHop) await withDeadline(opts.beforeHop(target.url), deadline);
    const follow = opts.followRedirects !== false;
    const res = await requestOnce(target, {
      deadline,
      maxBytes: opts.maxBytes ?? MAX_BODY_BYTES,
      headersOnly: !!opts.headersOnly,
      follow,
      accept: opts.accept ?? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'
    });
    const location = res.headers.location;
    if (follow && isRedirect(res.status) && location) {
      redirects.push({ url: target.url.href, status: res.status });
      if (redirects.length > maxRedirects) throw new GuardError('too_many_redirects', `The website redirects more than ${maxRedirects} times.`);
      let next: URL;
      try {
        next = new URL(location, target.url);
      } catch {
        throw new GuardError('bad_url', 'The website redirects to an address that is not valid.');
      }
      current = next;
      continue;
    }
    return {
      url: target.url.href,
      status: res.status,
      headers: res.headers,
      body: res.body,
      truncated: res.truncated,
      encodedBytes: res.encodedBytes,
      decodedBytes: res.decodedBytes,
      contentEncoding: (res.headers['content-encoding'] ?? '').toLowerCase(),
      ttfbMs: res.ttfbMs,
      totalMs: res.totalMs,
      redirects
    };
  }
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function withDeadline<T>(p: Promise<T>, deadline: number): Promise<T> {
  const ms = deadline - Date.now();
  if (ms <= 0) return Promise.reject(new GuardError('timeout', 'The website took longer than 10 seconds to answer.'));
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new GuardError('timeout', 'The website took longer than 10 seconds to answer.')), ms);
    })
  ]);
}
