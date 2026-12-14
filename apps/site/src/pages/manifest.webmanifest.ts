// Web app manifest. Names come from content/business.json; icons are made by scripts/make-images.ts.
import type { APIRoute } from 'astro';
import { business } from '@aa/core';

export const GET: APIRoute = () => {
  const manifest = {
    name: business.brand.name,
    short_name: business.brand.name,
    description: business.brand.tagline,
    lang: 'en-IN',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'browser',
    theme_color: '#0c1020',
    background_color: '#0c1020',
    icons: [
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
  return new Response(JSON.stringify(manifest, null, 2), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' }
  });
};
