// Message templates: the library (seeded defaults plus the owner's own), add / edit / duplicate / archive /
// reset, and the fill context for a picked lead or client (names, quote and invoice figures, consent fields).
import { formatPaise, publicValue } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow } from '../util.ts';
import { loadBusiness } from '../business-file.ts';
import { TEMPLATE_SEEDS } from '../template-seeds.ts';
import type { TemplateSeed } from '../template-seeds.ts';
import { TEMPLATE_AUDIENCES, TEMPLATE_CATEGORIES, TEMPLATE_CHANNELS, TEMPLATE_LANGUAGES, TEMPLATE_PURPOSES } from '../../shared/templates.ts';
import type { MessageTemplate } from '../../shared/templates.ts';
import { getContext } from '../template-context.ts';

const seeded = new WeakSet<object>();
const seedByKey = new Map(TEMPLATE_SEEDS.map((s) => [s.key, s]));

function seedValues(s: TemplateSeed) {
  return [s.title, s.category, s.channel, s.purpose, s.audience ?? 'contact', s.language ?? 'en', s.draft ? 1 : 0, s.subject ?? '', s.body] as const;
}

/** Adds any shipped template the database does not have yet (by seed_key). Archived seeds stay archived. */
export function ensureSeeds(app: AppContext): void {
  if (seeded.has(app.db)) return;
  tx(app.db, () => {
    const now = isoNow(app);
    for (const s of TEMPLATE_SEEDS) {
      run(
        app.db,
        `INSERT OR IGNORE INTO message_templates (seed_key, title, category, channel, purpose, audience, language, is_draft, subject, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        s.key, ...seedValues(s), now, now
      );
    }
  });
  seeded.add(app.db);
}

function isModified(t: MessageTemplate): boolean {
  const s = t.seed_key ? seedByKey.get(t.seed_key) : undefined;
  if (!s) return false;
  const [title, category, channel, purpose, audience, language, draft, subject, body] = seedValues(s);
  return t.title !== title || t.category !== category || t.channel !== channel || t.purpose !== purpose || t.audience !== audience || t.language !== language || t.is_draft !== draft || t.subject !== subject || t.body !== body;
}

function getTemplate(app: AppContext, id: number): MessageTemplate {
  const t = one<MessageTemplate>(app.db, 'SELECT * FROM message_templates WHERE id = ?', id);
  if (!t) throw notFound('Template not found.');
  return { ...t, modified: isModified(t) };
}

export const templateShape = {
  title: v.str({ max: 100, required: true }),
  category: v.enumOf(TEMPLATE_CATEGORIES),
  channel: v.enumOf(TEMPLATE_CHANNELS),
  purpose: v.enumOf(TEMPLATE_PURPOSES),
  audience: v.enumOf(TEMPLATE_AUDIENCES, { default: 'contact' }),
  language: v.enumOf(TEMPLATE_LANGUAGES, { default: 'en' }),
  is_draft: v.bool({ default: false }),
  subject: v.str({ max: 200 }),
  body: v.str({ max: 4000, required: true, oneLine: false })
};

function ownerValues(app: AppContext): Record<string, string> {
  const b = loadBusiness(app.config.businessJsonPath);
  return {
    'owner.name': publicValue(b.owner.displayName),
    'owner.business': publicValue(b.brand.name),
    'owner.phone': publicValue(b.contact.phoneDisplay),
    'owner.email': publicValue(b.contact.email),
    'owner.website': publicValue(b.site.url)
  };
}

export default function templateRoutes(r: Router): void {
  r.get('/api/templates', (ctx) => {
    ensureSeeds(ctx.app);
    const rows = all<MessageTemplate>(ctx.app.db, 'SELECT * FROM message_templates ORDER BY archived_at IS NOT NULL, category, title LIMIT 1000');
    return { templates: rows.map((t) => ({ ...t, modified: isModified(t) })), owner: ownerValues(ctx.app) };
  });

  /** Values for a lead or client: ?lead=ID or ?client=ID, optional &quote=ID / &invoice=ID. */
  r.get('/api/templates/context', (ctx) => {
    const q = ctx.query;
    const pick = (k: string) => (q.get(k) ? paramId(q.get(k) ?? '') : null);
    const lead = pick('lead');
    const client = pick('client');
    if (!lead === !client) throw badRequest('Pick one lead or one client.');
    return { ...getContext(ctx.app, { lead, client, quote: pick('quote'), invoice: pick('invoice') }, formatPaise), owner: ownerValues(ctx.app) };
  });

  r.post('/api/templates', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(templateShape, ctx.body);
    const id = tx(app.db, () => {
      const now = isoNow(app);
      const newId = run(
        app.db,
        'INSERT INTO message_templates (title, category, channel, purpose, audience, language, is_draft, subject, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        b.title, b.category, b.channel, b.purpose, b.audience, b.language, b.is_draft, b.subject, b.body, now, now
      ).lastInsertRowid;
      audit(app.db, now, { actor: me, action: 'template_create', targetType: 'template', targetId: newId });
      return newId;
    });
    return { template: getTemplate(app, id) };
  });

  r.put('/api/templates/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(templateShape, ctx.body);
    tx(app.db, () => {
      getTemplate(app, id);
      const now = isoNow(app);
      run(app.db, 'UPDATE message_templates SET title = ?, category = ?, channel = ?, purpose = ?, audience = ?, language = ?, is_draft = ?, subject = ?, body = ?, updated_at = ? WHERE id = ?', b.title, b.category, b.channel, b.purpose, b.audience, b.language, b.is_draft, b.subject, b.body, now, id);
      audit(app.db, now, { actor: me, action: 'template_update', targetType: 'template', targetId: id });
    });
    return { template: getTemplate(app, id) };
  });

  r.post('/api/templates/:id/duplicate', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const src = getTemplate(app, paramId(ctx.params.id));
    const id = tx(app.db, () => {
      const now = isoNow(app);
      const newId = run(
        app.db,
        'INSERT INTO message_templates (title, category, channel, purpose, audience, language, is_draft, subject, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        `${src.title} (copy)`.slice(0, 100), src.category, src.channel, src.purpose, src.audience, src.language, src.is_draft, src.subject, src.body, now, now
      ).lastInsertRowid;
      audit(app.db, now, { actor: me, action: 'template_duplicate', targetType: 'template', targetId: newId, details: { from: src.id } });
      return newId;
    });
    return { template: getTemplate(app, id) };
  });

  r.post('/api/templates/:id/archive', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ archived: v.bool({ default: true }) }, ctx.body);
    tx(app.db, () => {
      getTemplate(app, id);
      const now = isoNow(app);
      run(app.db, 'UPDATE message_templates SET archived_at = ?, updated_at = ? WHERE id = ?', b.archived ? now : null, now, id);
      audit(app.db, now, { actor: me, action: b.archived ? 'template_archive' : 'template_restore', targetType: 'template', targetId: id });
    });
    return { template: getTemplate(app, id) };
  });

  r.post('/api/templates/:id/reset', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const t = getTemplate(app, id);
      const s = t.seed_key ? seedByKey.get(t.seed_key) : undefined;
      if (!s) throw badRequest('Only the templates Studio ships with can be reset.');
      const now = isoNow(app);
      run(app.db, 'UPDATE message_templates SET title = ?, category = ?, channel = ?, purpose = ?, audience = ?, language = ?, is_draft = ?, subject = ?, body = ?, archived_at = NULL, updated_at = ? WHERE id = ?', ...seedValues(s), now, id);
      audit(app.db, now, { actor: me, action: 'template_reset', targetType: 'template', targetId: id });
    });
    return { template: getTemplate(app, id) };
  });

  r.post('/api/templates/reset-defaults', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    ensureSeeds(app);
    const count = tx(app.db, () => {
      const now = isoNow(app);
      let n = 0;
      for (const s of TEMPLATE_SEEDS) {
        n += run(app.db, 'UPDATE message_templates SET title = ?, category = ?, channel = ?, purpose = ?, audience = ?, language = ?, is_draft = ?, subject = ?, body = ?, archived_at = NULL, updated_at = ? WHERE seed_key = ?', ...seedValues(s), now, s.key).changes;
      }
      audit(app.db, now, { actor: me, action: 'template_reset_all', targetType: 'template', details: { count: n } });
      return n;
    });
    return { ok: true, count };
  });
}

