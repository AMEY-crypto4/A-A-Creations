// Security headers, Host allow-list (DNS-rebinding guard) and CSRF checks.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { allowedHosts, allowedOrigins, VITE_DEV_PORT } from './config.ts';
import type { StudioConfig } from './config.ts';
import { HttpError } from './errors.ts';

/**
 * CSP for the UI. No inline scripts. Styles come from the built CSS file only: React style props are
 * applied through the CSSOM, which CSP does not block, so 'unsafe-inline' is not needed.
 * img-src allows data: and blob: for QR codes; frame-src 'self' is reserved for wave-2 previews.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'"
].join('; ');

export function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

/** Headers a browser on this computer never sends. Their presence means the request came through a proxy. */
const PROXY_HEADERS = [
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'tailscale-user-login',
  'tailscale-user-name',
  'tailscale-user-profile-pic',
  'tailscale-app-capabilities'
];

function headerValue(req: IncomingMessage, name: string): string {
  const v = req.headers[name];
  return (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim();
}

/**
 * True when the request reached Studio through Tailscale Serve (or any other proxy) instead of a browser on
 * this computer: it names the Tailscale address, or carries proxy or Tailscale identity headers.
 */
export function isRemoteRequest(req: IncomingMessage, cfg: StudioConfig): boolean {
  const host = (req.headers.host ?? '').toLowerCase();
  if (cfg.remote && (host === cfg.remote.host || host === `${cfg.remote.host}:443`)) return true;
  return PROXY_HEADERS.some((h) => req.headers[h] !== undefined);
}

/**
 * How the request reached Studio, for the audit log. The Tailscale login itself is not recorded: audit details
 * never hold emails, and only logins listed in STUDIO_REMOTE_LOGINS get this far.
 */
export function accessVia(req: IncomingMessage, cfg: StudioConfig): { via: 'this_computer' | 'tailscale' } {
  return { via: isRemoteRequest(req, cfg) ? 'tailscale' : 'this_computer' };
}

/**
 * Host allow-list (blocks DNS rebinding and LAN access). A request from a browser on this computer must name
 * 127.0.0.1 or localhost on our port. A request through Tailscale Serve is accepted only when remote access is
 * on and Tailscale says it comes from an allowed login. Tailscale Serve adds Tailscale-User-Login for your
 * own devices and strips any copy a client sends; Tailscale Funnel (public links) and tagged devices never
 * carry it, so they are refused.
 */
export function checkHost(req: IncomingMessage, cfg: StudioConfig): void {
  const host = (req.headers.host ?? '').toLowerCase();
  const hosts = allowedHosts(cfg);
  if (cfg.dev) hosts.push(`127.0.0.1:${VITE_DEV_PORT}`, `localhost:${VITE_DEV_PORT}`);
  if (!isRemoteRequest(req, cfg)) {
    if (!hosts.includes(host)) throw new HttpError(421, 'bad_host', 'Studio only answers on 127.0.0.1.');
    return;
  }
  if (!cfg.remote) {
    throw new HttpError(421, 'remote_off', 'Remote access is off. Open Studio on this computer, or turn it on (apps/studio/docs/remote-access.md).');
  }
  if (!hosts.includes(host)) throw new HttpError(421, 'bad_host', 'Studio does not answer on this address.');
  const login = headerValue(req, 'tailscale-user-login').toLowerCase();
  if (!login) throw new HttpError(403, 'remote_identity', 'Studio only opens on your own Tailscale devices. Public links are refused.');
  if (!cfg.remote.logins.includes(login)) throw new HttpError(403, 'remote_identity', 'This Tailscale account is not allowed to open Studio.');
}

/**
 * Mutating requests need X-Studio: 1 (a custom header forces a CORS preflight that we never approve) and a
 * same-origin Origin. When the browser sends Origin "null" or none, Sec-Fetch-Site must say same-origin.
 */
export function checkCsrf(req: IncomingMessage, cfg: StudioConfig): void {
  if (req.headers['x-studio'] !== '1') throw new HttpError(403, 'csrf', 'Missing X-Studio header.');
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') throw new HttpError(403, 'csrf', 'Cross-site request refused.');
  if (origin && origin !== 'null') {
    if (!allowedOrigins(cfg).includes(origin)) throw new HttpError(403, 'csrf', 'Cross-origin request refused.');
    return;
  }
  if (site !== 'same-origin') throw new HttpError(403, 'csrf', 'Request origin could not be verified.');
}
