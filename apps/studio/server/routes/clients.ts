// Clients and the pipeline: records, stage moves (kanban/list), notes, and a detail view that links the
// client's quotes, invoices, projects and timeline.
import { industries } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { conflict, notFound } from '../errors.ts';
import { emailField, paramId, parse, phoneField, urlField, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity } from '../util.ts';
import { setStage } from '../pipeline.ts';
import { pruneSitePhotos } from '../sitegen/repo.ts';
import { GSTIN_RE, INDIAN_STATES, PIPELINE_STAGES } from '../../shared/constants.ts';
import type { PipelineStage } from '../../shared/constants.ts';

export interface ClientRow {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  industry: string;
  gstin: string;
  website: string;
  instagram: string;
  notes: string;
  stage: PipelineStage;
  stage_changed_at: string;
  follow_up_date: string | null;
  first_contacted_on: string | null;
  last_contacted_at: string | null;
  contact_count: number;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  created_at: string;
  updated_at: string;
}

const STATE_NAMES = INDIAN_STATES.map((s) => s.name);
const INDUSTRY_IDS = industries.map((i) => i.id);

export const clientShape = {
  business_name: v.str({ max: 120, required: true }),
  contact_name: v.str({ max: 100 }),
  phone: phoneField,
  email: emailField,
  city: v.str({ max: 80 }),
  state: v.str({ max: 60, check: (s) => (STATE_NAMES.includes(s) ? '' : 'Choose a state from the list.') }),
  industry: v.str({ max: 40, check: (s) => (s === 'other' || INDUSTRY_IDS.includes(s) ? '' : 'Choose an industry from the list.') }),
  gstin: v.str({ max: 15, upper: true, pattern: GSTIN_RE, message: 'A GSTIN has 15 characters, for example 27ABCDE1234F1Z5.' }),
  website: urlField,
  instagram: v.str({ max: 200 }),
  notes: v.str({ max: 2000, oneLine: false }),
  follow_up_date: v.date(),
  whatsapp_opt_in_at: v.date(),
  do_not_contact: v.bool({ default: false })
};

export function getClient(app: AppContext, id: number): ClientRow {
  const c = one<ClientRow>(app.db, 'SELECT * FROM clients WHERE id = ?', id);
  if (!c) throw notFound('Client not found.');
  return c;
}

/** GSTIN characters 3-12 are the holder's PAN: lists only show the state code and the last 3 characters. */
export function maskGstin(gstin: string): string {
  return gstin ? `${gstin.slice(0, 2)}••••••••••${gstin.slice(-3)}` : '';
}

export default function clientRoutes(r: Router): void {
  r.get('/api/clients', (ctx) => {
    const q = (ctx.query.get('q') ?? '').trim().slice(0, 100);
    const stage = ctx.query.get('stage') ?? '';
    const where: string[] = [];
    const params: string[] = [];
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      where.push("(c.business_name LIKE ? ESCAPE '\\' OR c.contact_name LIKE ? ESCAPE '\\' OR c.city LIKE ? ESCAPE '\\')");
      params.push(like, like, like);
    }
    if ((PIPELINE_STAGES as readonly string[]).includes(stage)) {
      where.push('c.stage = ?');
      params.push(stage);
    }
    const clients = all<ClientRow & { unpaid: number; open_projects: number }>(
      ctx.app.db,
      `SELECT c.*,
        COALESCE((SELECT SUM(i.total - i.amount_paid) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('issued', 'part_paid')), 0) AS unpaid,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id AND p.status NOT IN ('done', 'cancelled')) AS open_projects
       FROM clients c ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY c.updated_at DESC LIMIT 1000`,
      ...params
    );
    return { clients: clients.map((c) => ({ ...c, gstin: maskGstin(c.gstin), notes: undefined })) };
  });

  r.post('/api/clients', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ ...clientShape, stage: v.enumOf(PIPELINE_STAGES, { default: 'lead' }) }, ctx.body);
    const id = tx(app.db, () => {
      const now = isoNow(app);
      const newId = run(
        app.db,
        `INSERT INTO clients (business_name, contact_name, phone, email, city, state, industry, gstin, website, instagram, notes, stage, stage_changed_at,
          follow_up_date, whatsapp_opt_in_at, do_not_contact, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b.business_name, b.contact_name, b.phone, b.email, b.city, b.state, b.industry, b.gstin, b.website, b.instagram, b.notes, b.stage, now,
        b.do_not_contact ? null : b.follow_up_date, b.whatsapp_opt_in_at, b.do_not_contact, now, now
      ).lastInsertRowid;
      logActivity(app, { clientId: newId, kind: 'created', summary: 'Client added' });
      audit(app.db, now, { actor: me, action: 'client_create', targetType: 'client', targetId: newId });
      return newId;
    });
    return { client: getClient(app, id) };
  });

  r.get('/api/clients/:id', (ctx) => {
    const app = ctx.app;
    const client = getClient(app, paramId(ctx.params.id));
    return {
      client,
      // Includes the history from before the lead was converted (moved over on conversion).
      activities: all(app.db, 'SELECT id, at, kind, summary, ref_type, ref_id, project_id, lead_id, channel, outcome FROM activities WHERE client_id = ? ORDER BY at DESC, id DESC LIMIT 300', client.id),
      quotes: all(app.db, 'SELECT id, number, status, title, issue_date, valid_until, total FROM quotes WHERE client_id = ? ORDER BY id DESC', client.id),
      invoices: all(app.db, 'SELECT id, number, kind, status, issue_date, due_date, total, amount_paid FROM invoices WHERE client_id = ? ORDER BY id DESC', client.id),
      projects: all(app.db, 'SELECT id, name, type, status, start_date, due_date FROM projects WHERE client_id = ? ORDER BY id DESC', client.id),
      leads: all(app.db, 'SELECT id, business_name, source, created_at FROM leads WHERE client_id = ?', client.id)
    };
  });

  r.put('/api/clients/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(clientShape, ctx.body);
    tx(app.db, () => {
      const before = getClient(app, id);
      const now = isoNow(app);
      run(
        app.db,
        `UPDATE clients SET business_name = ?, contact_name = ?, phone = ?, email = ?, city = ?, state = ?, industry = ?, gstin = ?, website = ?, instagram = ?, notes = ?,
         follow_up_date = ?, whatsapp_opt_in_at = ?, do_not_contact = ?, updated_at = ? WHERE id = ?`,
        b.business_name, b.contact_name, b.phone, b.email, b.city, b.state, b.industry, b.gstin, b.website, b.instagram, b.notes,
        b.do_not_contact ? null : b.follow_up_date, b.whatsapp_opt_in_at, b.do_not_contact, now, id
      );
      if (!before.do_not_contact && b.do_not_contact) logActivity(app, { clientId: id, kind: 'status', summary: 'Marked do not contact' });
      if (!before.whatsapp_opt_in_at && b.whatsapp_opt_in_at) logActivity(app, { clientId: id, kind: 'consent', summary: `WhatsApp opt-in logged (${b.whatsapp_opt_in_at})` });
      const after = { ...b, follow_up_date: b.do_not_contact ? null : b.follow_up_date, do_not_contact: b.do_not_contact ? 1 : 0 };
      const changed = (Object.keys(after) as Array<keyof typeof after>).filter((k) => (before[k] ?? null) !== (after[k] ?? null));
      if (changed.length) audit(app.db, now, { actor: me, action: 'client_update', targetType: 'client', targetId: id, details: { fields: changed } });
    });
    return { client: getClient(app, id) };
  });

  r.delete('/api/clients/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      getClient(app, id);
      const linked = one<{ n: number }>(
        app.db,
        'SELECT (SELECT COUNT(*) FROM quotes WHERE client_id = ?) + (SELECT COUNT(*) FROM invoices WHERE client_id = ?) + (SELECT COUNT(*) FROM projects WHERE client_id = ?) AS n',
        id,
        id,
        id
      );
      if (linked && linked.n > 0) throw conflict('This client has quotes, invoices or projects. Mark the client as Lost instead of deleting.');
      run(app.db, 'DELETE FROM clients WHERE id = ?', id);
      audit(app.db, isoNow(app), { actor: me, action: 'client_delete', targetType: 'client', targetId: id });
    });
    pruneSitePhotos(app);
    return { ok: true };
  });

  r.post('/api/clients/:id/stage', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ stage: v.enumOf(PIPELINE_STAGES) }, ctx.body);
    tx(app.db, () => {
      getClient(app, id);
      const moved = setStage(app, id, b.stage);
      if (moved) audit(app.db, isoNow(app), { actor: me, action: 'client_stage', targetType: 'client', targetId: id, details: { from: moved.from, to: moved.to } });
    });
    return { client: getClient(app, id) };
  });

  r.post('/api/clients/:id/notes', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ text: v.str({ max: 1000, required: true, oneLine: false }) }, ctx.body);
    tx(app.db, () => {
      getClient(app, id);
      logActivity(app, { clientId: id, kind: 'note', summary: b.text });
      run(app.db, 'UPDATE clients SET updated_at = ? WHERE id = ?', isoNow(app), id);
    });
    return { ok: true };
  });
}
