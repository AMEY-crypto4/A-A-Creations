// Business profile: public fields in content/business.json (atomic write, "$comment" kept, validated, logged)
// and private fields in the database only (registered address, bank details, UPI ID). Plus a read-only
// price list with the workbook margin maths.
import { margin, pricing } from '@aa/core';
import { run } from '../db.ts';
import { currentUser } from '../router.ts';
import type { Router } from '../router.ts';
import { invalid } from '../errors.ts';
import { parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { getSetting, isoNow, setSetting } from '../util.ts';
import { findPlaceholders, readBusinessRaw, sectionComments, validatePublicProfile, writeBusinessPublic } from '../business-file.ts';
import { privateProfile } from '../billing.ts';
import { IFSC_RE, UPI_RE } from '../../shared/constants.ts';

const privateShape = {
  registered_address: v.str({ max: 300, oneLine: false }),
  bank_account_name: v.str({ max: 100 }),
  bank_name: v.str({ max: 100 }),
  bank_account_number: v.str({ max: 18, pattern: /^[0-9]{9,18}$/, message: 'Account numbers are 9 to 18 digits.' }),
  bank_ifsc: v.str({ max: 11, upper: true, pattern: IFSC_RE, message: 'IFSC has 11 characters, for example SBIN0001234.' }),
  upi_id: v.str({ max: 100, pattern: UPI_RE, message: 'A UPI ID looks like name@bank.' })
};

export default function profileRoutes(r: Router): void {
  r.get('/api/profile', (ctx) => {
    const app = ctx.app;
    const raw = readBusinessRaw(app.config.businessJsonPath);
    return {
      public: raw,
      placeholders: findPlaceholders(raw),
      comments: sectionComments(raw),
      private: privateProfile(app),
      file: app.config.businessJsonPath,
      lastPublicChange: getSetting(app.db, 'profile.public_changed_at')
    };
  });

  r.put(
    '/api/profile/public',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const patch = validatePublicProfile(ctx.body);
      const changed = writeBusinessPublic(app.config.businessJsonPath, patch);
      const now = isoNow(app);
      if (changed.length) {
        setSetting(app.db, 'profile.public_changed_at', now, now);
        audit(app.db, now, { actor: me, action: 'profile_update', targetType: 'business_json', details: { fields: changed } });
      }
      const raw = readBusinessRaw(app.config.businessJsonPath);
      return { changed, rebuildNeeded: changed.length > 0, public: raw, placeholders: findPlaceholders(raw) };
    },
    { roles: ['owner'] }
  );

  r.put(
    '/api/profile/private',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const b = parse(privateShape, ctx.body);
      if (!!b.bank_account_number !== !!b.bank_ifsc) {
        throw invalid(b.bank_account_number ? { bank_ifsc: 'Add the IFSC with the account number.' } : { bank_account_number: 'Add the account number with the IFSC.' });
      }
      const before = privateProfile(app);
      const changed = (Object.keys(b) as Array<keyof typeof b>).filter((k) => before[k] !== b[k]);
      const now = isoNow(app);
      run(
        app.db,
        `UPDATE business_private SET registered_address = ?, bank_account_name = ?, bank_name = ?, bank_account_number = ?, bank_ifsc = ?, upi_id = ?, updated_at = ?
         WHERE id = 1`,
        b.registered_address, b.bank_account_name, b.bank_name, b.bank_account_number, b.bank_ifsc, b.upi_id, now
      );
      if (changed.length) audit(app.db, now, { actor: me, action: 'profile_private_update', targetType: 'business_private', details: { fields: changed } });
      return { private: privateProfile(app), changed };
    },
    { roles: ['owner'] }
  );

  r.get('/api/profile/pricing', () => {
    const item = (id: string, name: string, price: number, hours: number, unit: string, from: boolean, group: string) => ({
      id,
      name,
      price,
      hours,
      unit,
      from,
      group,
      margin: margin(price, hours)
    });
    return {
      internal: pricing.internal,
      terms: pricing.terms,
      packages: pricing.packages.map((p) => item(p.id, p.name, p.price, p.estHours, p.unit, p.priceFrom, 'package')),
      addons: pricing.addons.map((a) => item(a.id, a.name, a.price, a.estHours, a.unit, !!a.priceFrom, a.group)),
      bundles: pricing.bundles.map((bundle) => {
        const pkg = pricing.packages.find((p) => p.id === bundle.basePackage);
        const hours = (pkg?.estHours ?? 0) + bundle.addons.reduce((s, id) => s + (pricing.addons.find((a) => a.id === id)?.estHours ?? 0), 0);
        return item(bundle.id, bundle.name, bundle.price, hours, 'one-time', false, 'bundle');
      })
    };
  });
}
