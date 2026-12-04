// defaultSpec: the starting point for Studio's "New site" button. Only neutral, editable
// defaults: no trust points, testimonials, prices or claims are invented for the client.
import type { ClientSiteSpec } from '@aa/core';
import { getIndustry, slugify } from '@aa/core';
import { getPreset } from './presets.ts';

export function defaultSpec(industryId: string, businessName: string): ClientSiteSpec {
  const industry = getIndustry(industryId);
  const preset = getPreset(industryId);
  const name = (businessName ?? '').trim() || 'New business';
  const slug = slugify(name) || 'new-site';
  const spec: ClientSiteSpec = {
    version: 1,
    slug,
    industry: industry ? industry.id : industryId,
    business: {
      name,
      tagline: preset.defaultTagline,
      hours: [],
      trustPoints: []
    },
    theme: { primary: preset.defaultPrimary, accent: preset.defaultAccent, style: preset.defaultStyle },
    sections: { services: [], team: [], gallery: [], testimonials: [], faq: [] },
    seo: {},
    privacy: {}
  };
  if (industry) {
    spec.catalogue = {
      enabled: true,
      itemLabel: industry.catalogue.itemLabel,
      priceMode: industry.catalogue.priceMode,
      categories: [...industry.catalogue.categories],
      items: []
    };
  }
  return spec;
}
