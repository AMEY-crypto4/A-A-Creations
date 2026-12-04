// /.well-known/security.txt (RFC 9116). Contact comes from content/business.json; Expires is one
// year after the build, so the site must be rebuilt and redeployed at least once a year (see README).
import type { APIRoute } from 'astro';
import { business } from '@aa/core';

export const GET: APIRoute = () => {
  const expires = new Date();
  expires.setUTCFullYear(expires.getUTCFullYear() + 1);
  expires.setUTCMilliseconds(0);
  const url = (path: string) => new URL(path, business.site.url).toString();
  const body = [
    `Contact: mailto:${business.contact.email}`,
    `Expires: ${expires.toISOString().replace('.000Z', 'Z')}`,
    'Preferred-Languages: en, hi',
    `Policy: ${url('/security/')}`,
    `Canonical: ${url('/.well-known/security.txt')}`,
    ''
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
