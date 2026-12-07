// Reference data for the UI: price list (with internal hours for margins), industries, checklist templates
// and the tax context (GST registration, home state) from the current business profile.
import { industries, pricing, DEFAULT_SAC } from '@aa/core';
import type { Router } from '../router.ts';
import { loadBusiness } from '../business-file.ts';
import { CHECKLISTS } from '../checklists.ts';

export default function catalogRoutes(r: Router): void {
  r.get('/api/catalog', (ctx) => {
    const business = loadBusiness(ctx.app.config.businessJsonPath);
    return {
      pricing,
      industries: industries.map((i) => ({ id: i.id, name: i.name })),
      checklists: CHECKLISTS,
      defaultSac: DEFAULT_SAC,
      tax: {
        gstRegistered: business.legal.gstRegistered,
        homeState: business.location.region,
        defaultRate: 18
      },
      business: {
        brandName: business.brand.name,
        ownerName: business.owner.displayName,
        whatsapp: business.contact.whatsapp
      }
    };
  });
}
