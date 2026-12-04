// Shared test fixtures for @aa/sitegen.
import type { ClientSiteSpec } from '@aa/core';
import type { GeneratedFile } from '../src/types.ts';

export const XSS = `<script>alert(1)</script>"'><img src=x onerror=alert(2)>`;

/** A small, valid jeweller spec. Each call returns a fresh copy that tests may change. */
export function jewellerSpec(): ClientSiteSpec {
  return {
    version: 1,
    slug: 'test-jewellers',
    industry: 'jewellers',
    business: {
      name: 'Test Jewellers',
      tagline: 'Fine gold in Andheri',
      about: 'A family jeweller.\n\nSecond paragraph.',
      phoneE164: '+918454021541',
      phoneDisplay: '+91 84540 21541',
      whatsapp: '918454021541',
      address: '1 Test Road, Andheri West',
      city: 'Mumbai',
      hours: [{ days: 'Monday to Saturday', time: '11 am to 8 pm' }],
      trustPoints: ['BIS hallmarked gold']
    },
    theme: { primary: '#6b1d2f', accent: '#b8913a', style: 'classic' },
    sections: {
      services: [{ title: 'Custom orders', description: 'Made to your design.' }],
      faq: [{ q: 'Do you exchange old gold?', a: 'Yes, at the day rate.' }]
    },
    catalogue: {
      enabled: true,
      itemLabel: 'design',
      priceMode: 'on-request',
      categories: ['Rings', 'Necklaces'],
      items: [
        { code: 'RG-1', name: 'Solitaire ring', category: 'Rings', price: 25000, attrs: { metal: 'Gold', purity: '22K' }, badge: 'New' },
        { code: 'RG-2', name: 'Twist band', category: 'Rings', attrs: { metal: 'Rose gold', purity: '18K' } },
        { code: 'NK-1', name: 'Temple necklace', category: 'Necklaces', description: 'Lakshmi motif.', attrs: { metal: 'Gold' } }
      ]
    },
    seo: { description: 'Gold and diamond jewellery in Andheri, Mumbai.' }
  };
}

export function htmlFiles(files: GeneratedFile[]): GeneratedFile[] {
  return files.filter((f) => f.path.endsWith('.html'));
}

export function text(files: GeneratedFile[], path: string): string {
  const f = files.find((x) => x.path === path);
  if (!f) throw new Error(`no file ${path}; have ${files.map((x) => x.path).join(', ')}`);
  return typeof f.content === 'string' ? f.content : new TextDecoder().decode(f.content);
}

/** Bodies of every <script> element except JSON-LD blocks. */
export function inlineScripts(htmlText: string): string[] {
  const out: string[] = [];
  for (const m of htmlText.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] ?? '';
    if (/type="application\/ld\+json"/.test(attrs)) continue;
    if (/\bsrc=/.test(attrs) && !(m[2] ?? '').trim()) continue;
    out.push(m[0]);
  }
  return out;
}

/**
 * Every real tag in a page with its quoted attribute values blanked, so escaped text such as
 * "&lt;img onerror=" inside text or attribute values cannot cause false matches.
 * Escaped output never has a raw "<" outside tags, so this split is exact.
 */
export function tagsOf(htmlText: string): string[] {
  return [...htmlText.matchAll(/<[a-zA-Z][^>]*>/g)].map((m) => m[0].replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''"));
}

export function jsonLdBlocks(htmlText: string): string[] {
  return [...htmlText.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');
}
