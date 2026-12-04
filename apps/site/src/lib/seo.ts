// Structured data (JSON-LD) builders. Rendered with safeJsonLd() inside <script type="application/ld+json">,
// which is a data block and is not executed, so it is allowed under the strict CSP.
import { business, safeHttpUrl, isPlaceholder } from '@aa/core';
import { abs } from './site.ts';

const ORG_ID = abs('/#organization');
const BIZ_ID = abs('/#business');
const SITE_ID = abs('/#website');

function sameAs(): string[] {
  return Object.values(business.social)
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '' && !isPlaceholder(v))
    .map((v) => safeHttpUrl(v))
    .filter((v) => v !== '');
}

export function siteGraph(): Record<string, unknown> {
  const links = sameAs();
  const organization: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: business.brand.name,
    url: abs('/'),
    logo: { '@type': 'ImageObject', url: abs('/logo-512.png'), width: 512, height: 512 },
    email: business.contact.email,
    telephone: business.contact.phoneE164,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      email: business.contact.email,
      telephone: business.contact.phoneE164,
      areaServed: business.location.country
    }
  };
  if (links.length) organization.sameAs = links;

  const service: Record<string, unknown> = {
    '@type': 'ProfessionalService',
    '@id': BIZ_ID,
    name: business.brand.name,
    description: business.brand.description,
    url: abs('/'),
    image: abs('/og-image.png'),
    logo: abs('/logo-512.png'),
    email: business.contact.email,
    telephone: business.contact.phoneE164,
    priceRange: '₹₹',
    // City and region only: no street address is ever published (business.location.publishStreetAddress).
    address: {
      '@type': 'PostalAddress',
      addressLocality: business.location.city,
      addressRegion: business.location.region,
      addressCountry: business.location.country
    },
    areaServed: { '@type': 'Country', name: business.location.areaServed },
    parentOrganization: { '@id': ORG_ID }
  };
  if (links.length) service.sameAs = links;

  const website = {
    '@type': 'WebSite',
    '@id': SITE_ID,
    url: abs('/'),
    name: business.brand.name,
    inLanguage: 'en-IN',
    publisher: { '@id': ORG_ID }
  };

  return { '@context': 'https://schema.org', '@graph': [organization, service, website] };
}

export function breadcrumbs(items: Array<{ name: string; path: string }>): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: abs(item.path)
    }))
  };
}

/** Plain text from our own trusted answer HTML (for FAQPage answers). */
export function htmlToText(html: string): string {
  return html
    .replace(/<\/p>\s*<p>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function faqPage(items: Array<{ q: string; a: string }>): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: htmlToText(item.a) }
    }))
  };
}
