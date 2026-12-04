// robots.txt: allow everything public and point to the sitemap. Internal or legacy URLs are never
// listed here (listing them would advertise them); they return 404 instead (see /netlify.toml).
import type { APIRoute } from 'astro';
import { business } from '@aa/core';

export const GET: APIRoute = () => {
  const sitemap = new URL('/sitemap-index.xml', business.site.url).toString();
  const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${sitemap}`, ''].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
