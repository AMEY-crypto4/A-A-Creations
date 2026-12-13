// Logo & brand kits: save, list, update and delete kits. The browser sends only settings; the server validates
// them and draws the SVGs itself with the shared logo engine, so stored SVG is always our own markup.
// Other tools read a client's logo with GET /api/brand-kits?client=<id> (inline SVG strings in the response).
import { industries } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity } from '../util.ts';
import { LOGO_FONTS, LOGO_KERNING } from '../../shared/logo/font-data.ts';
import { renderLogo } from '../../shared/logo/render.ts';
import { fontOf } from '../../shared/logo/mark.ts';
import type { FontSet } from '../../shared/logo/mark.ts';
import { missingChars } from '../../shared/logo/text.ts';
import {
  FRAME_STYLES,
  HEX_RE,
  INITIALS_RE,
  LOGO_FONT_IDS,
  LOGO_FRAMES,
  LOGO_ICONS,
  LOGO_LAYOUTS,
  LOGO_ORNAMENTS,
  LOGO_VARIANTS,
  NAME_MAX,
  TAGLINE_MAX,
  TEXT_CASES
} from '../../shared/logo/types.ts';
import type { LogoSettings, LogoVariant } from '../../shared/logo/types.ts';

export const FONT_SET: FontSet = { fonts: LOGO_FONTS, kerning: LOGO_KERNING };

const INDUSTRY_IDS = industries.map((i) => i.id);
const hex = v.str({ max: 7, lower: true, required: true, pattern: HEX_RE, message: 'Use a colour like #5e1a2e.' });

export const logoSettingsShape = {
  name: v.str({ max: NAME_MAX, required: true }),
  tagline: v.str({ max: TAGLINE_MAX }),
  industry: v.str({ max: 40, check: (s) => (s === 'other' || INDUSTRY_IDS.includes(s) ? '' : 'Choose an industry from the list.') }),
  initials: v.str({ max: 3, pattern: INITIALS_RE, message: 'Use 1 to 3 letters or digits.' }),
  layout: v.enumOf(LOGO_LAYOUTS),
  showIcon: v.bool({ default: true }),
  icon: v.enumOf(LOGO_ICONS),
  frame: v.enumOf(LOGO_FRAMES),
  frameStyle: v.enumOf(FRAME_STYLES),
  font: v.enumOf(LOGO_FONT_IDS),
  taglineFont: v.enumOf(LOGO_FONT_IDS),
  textCase: v.enumOf(TEXT_CASES),
  tracking: v.num({ min: -50, max: 400, integer: true }),
  ornament: v.enumOf(LOGO_ORNAMENTS),
  colors: v.obj({ primary: hex, accent: hex, ink: hex, light: hex, dark: hex }),
  palette: v.str({ max: 40 })
};

/** Validates settings (shape, then characters the chosen fonts can draw). Throws 400. */
export function parseLogoSettings(input: unknown): LogoSettings {
  const s = parse(logoSettingsShape, input) as LogoSettings;
  const errors: Record<string, string> = {};
  const nameMissing = missingChars(fontOf(FONT_SET, s.font), s.name.toUpperCase() + s.name);
  if (nameMissing.length) errors.name = `The logo fonts cannot draw: ${nameMissing.join(' ')}. Use English letters, digits and common punctuation.`;
  const tagMissing = missingChars(fontOf(FONT_SET, s.taglineFont), s.tagline.toUpperCase() + s.tagline);
  if (tagMissing.length) errors.tagline = `The logo fonts cannot draw: ${tagMissing.join(' ')}.`;
  if (Object.keys(errors).length) throw badRequest('Some characters cannot be drawn in the logo fonts.', errors);
  return s;
}

interface KitRow {
  id: number;
  client_id: number | null;
  name: string;
  settings: string;
  svg: string;
  mark_svg: string;
  created_at: string;
  updated_at: string;
  client_name?: string | null;
}

function present(k: KitRow) {
  const settings = JSON.parse(k.settings) as LogoSettings;
  // svg first: other tools take the first inline SVG they find.
  return { svg: k.svg, mark_svg: k.mark_svg, id: k.id, client_id: k.client_id, client_name: k.client_name ?? null, name: k.name, colors: settings.colors, settings, created_at: k.created_at, updated_at: k.updated_at };
}

function getKit(app: AppContext, id: number): KitRow {
  const k = one<KitRow>(app.db, 'SELECT k.*, c.business_name AS client_name FROM brand_kits k LEFT JOIN clients c ON c.id = k.client_id WHERE k.id = ?', id);
  if (!k) throw notFound('Brand kit not found.');
  return k;
}

function checkClient(app: AppContext, clientId: number | null): void {
  if (clientId !== null && !one(app.db, 'SELECT id FROM clients WHERE id = ?', clientId)) throw badRequest('Client not found.', { client_id: 'Choose a client from the list.' });
}

const bodyShape = { client_id: v.id(), settings: (x: unknown) => x };

export default function brandRoutes(r: Router): void {
  r.get('/api/brand-kits', (ctx) => {
    const raw = ctx.query.get('client');
    const sql = 'SELECT k.*, c.business_name AS client_name FROM brand_kits k LEFT JOIN clients c ON c.id = k.client_id';
    const kits = raw ? all<KitRow>(ctx.app.db, `${sql} WHERE k.client_id = ? ORDER BY k.updated_at DESC LIMIT 50`, paramId(raw)) : all<KitRow>(ctx.app.db, `${sql} ORDER BY k.updated_at DESC LIMIT 200`);
    return { kits: kits.map(present) };
  });

  r.get('/api/brand-kits/:id', (ctx) => ({ kit: present(getKit(ctx.app, paramId(ctx.params.id))) }));

  /** One variant as an SVG file (for <img src> in other tools and prints). */
  r.get('/api/brand-kits/:id/svg', (ctx) => {
    const k = getKit(ctx.app, paramId(ctx.params.id));
    const variant = (LOGO_VARIANTS as readonly string[]).includes(ctx.query.get('variant') ?? '') ? (ctx.query.get('variant') as LogoVariant) : 'full';
    const svg = variant === 'full' ? k.svg : renderLogo(FONT_SET, JSON.parse(k.settings) as LogoSettings, variant, { idPrefix: `kit${k.id}` }).svg;
    return rawReply(svg, 'image/svg+xml; charset=utf-8', { 'Cache-Control': 'no-store' });
  });

  r.post('/api/brand-kits', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(bodyShape, ctx.body);
    const s = parseLogoSettings(b.settings);
    const id = tx(app.db, () => {
      checkClient(app, b.client_id);
      const now = isoNow(app);
      const svg = renderLogo(FONT_SET, s, 'full', { idPrefix: 'kit' }).svg;
      const mark = renderLogo(FONT_SET, s, 'avatar', { idPrefix: 'kitmark' }).svg;
      const newId = run(app.db, 'INSERT INTO brand_kits (client_id, name, settings, svg, mark_svg, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', b.client_id, s.name, JSON.stringify(s), svg, mark, now, now).lastInsertRowid;
      if (b.client_id) logActivity(app, { clientId: b.client_id, kind: 'brand_kit', summary: 'Brand kit saved', refType: 'brand_kit', refId: newId });
      audit(app.db, now, { actor: me, action: 'brand_kit_create', targetType: 'brand_kit', targetId: newId });
      return newId;
    });
    return { kit: present(getKit(app, id)) };
  });

  r.put('/api/brand-kits/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(bodyShape, ctx.body);
    const s = parseLogoSettings(b.settings);
    tx(app.db, () => {
      getKit(app, id);
      checkClient(app, b.client_id);
      const now = isoNow(app);
      const svg = renderLogo(FONT_SET, s, 'full', { idPrefix: 'kit' }).svg;
      const mark = renderLogo(FONT_SET, s, 'avatar', { idPrefix: 'kitmark' }).svg;
      run(app.db, 'UPDATE brand_kits SET client_id = ?, name = ?, settings = ?, svg = ?, mark_svg = ?, updated_at = ? WHERE id = ?', b.client_id, s.name, JSON.stringify(s), svg, mark, now, id);
      audit(app.db, now, { actor: me, action: 'brand_kit_update', targetType: 'brand_kit', targetId: id });
    });
    return { kit: present(getKit(app, id)) };
  });

  r.delete('/api/brand-kits/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      getKit(app, id);
      run(app.db, 'DELETE FROM brand_kits WHERE id = ?', id);
      audit(app.db, isoNow(app), { actor: me, action: 'brand_kit_delete', targetType: 'brand_kit', targetId: id });
    });
    return { ok: true };
  });
}
