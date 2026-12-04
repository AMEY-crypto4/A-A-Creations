// Netlify Function (v2): POST /api/enquiry. All logic lives in ../lib/enquiry.ts (unit-tested).
// No external packages. Environment:
//   URL                   set by Netlify; submissions are forwarded to `${URL}/` as Netlify Forms "enquiry".
//   TURNSTILE_SECRET_KEY  optional; when set, a Cloudflare Turnstile token is required (see docs/COMPLIANCE.md).
//   RATE_LIMIT_SALT       optional; salt for the hashed IP used by the in-memory rate limit.
import { handleEnquiry } from '../lib/enquiry.ts';

/** The parts of Netlify's v2 Context this function uses (no @netlify/functions dependency). */
interface NetlifyContext {
  ip?: string;
}

export default async (req: Request, context?: NetlifyContext): Promise<Response> => {
  const env = process.env;
  return handleEnquiry(req, {
    env: {
      URL: env.URL,
      DEPLOY_PRIME_URL: env.DEPLOY_PRIME_URL,
      DEPLOY_URL: env.DEPLOY_URL,
      TURNSTILE_SECRET_KEY: env.TURNSTILE_SECRET_KEY,
      RATE_LIMIT_SALT: env.RATE_LIMIT_SALT
    },
    ip: context?.ip ?? req.headers.get('x-nf-client-connection-ip') ?? ''
  });
};

export const config = { path: '/api/enquiry' };
