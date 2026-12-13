// Website audits: check one URL or the websites of chosen leads (queued, 3 at a time), read a report, and
// mark a lead "audit sent". Every fetch goes through the SSRF guard in server/netguard.ts.
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity } from '../util.ts';
import { AUDIT_BULK_MAX, topProblems } from '../../shared/finder.ts';
import type { AuditFinding } from '../../shared/finder.ts';
import { LEAD_STATUS_LABEL } from '../../shared/constants.ts';
import type { LeadStatus } from '../../shared/constants.ts';
import { normaliseAuditUrl } from '../site-audit/run.ts';
import { kickQueue, queueCounts } from '../site-audit/queue.ts';

interface AuditRow {
  id: number;
  url: string;
  final_url: string;
  lead_id: number | null;
  batch: string;
  status: string;
  score: number | null;
  findings: string;
  metrics: string;
  error: string;
  created_at: string;
  started_at: string | null;
  fetched_at: string | null;
}

const LIST_COLS = 'a.id, a.url, a.final_url, a.lead_id, a.batch, a.status, a.score, a.error, a.created_at, a.fetched_at, l.business_name AS lead_name';

/** Quick checks before queueing (scheme, port, credentials, local names). DNS is checked when it runs. */
function precheck(raw: string): string {
  const url = normaliseAuditUrl(raw);
  if (!url) throw badRequest('Enter a website address, for example https://example.com', { url: 'Not a web address.' });
  const u = new URL(url);
  if (u.username || u.password) throw badRequest('Addresses with a user name or password are not checked.', { url: 'Remove the user name and password.' });
  return url;
}

function newBatch(): string {
  return `b${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export default function auditRoutes(r: Router): void {
  r.get('/api/audits', (ctx) => {
    const app = ctx.app;
    kickQueue(app);
    const where: string[] = [];
    const params: Array<string | number> = [];
    const lead = ctx.query.get('lead');
    if (lead) {
      where.push('a.lead_id = ?');
      params.push(paramId(lead));
    }
    const batch = (ctx.query.get('batch') ?? '').slice(0, 40);
    if (batch) {
      where.push('a.batch = ?');
      params.push(batch);
    }
    const limit = Math.min(Math.max(Number(ctx.query.get('limit')) || 50, 1), 200);
    const audits = all(app.db, `SELECT ${LIST_COLS} FROM site_audits a LEFT JOIN leads l ON l.id = a.lead_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.id DESC LIMIT ${limit}`, ...params);
    const progress = batch
      ? one<{ total: number; done: number; failed: number }>(app.db, "SELECT COUNT(*) AS total, SUM(status = 'done') AS done, SUM(status = 'failed') AS failed FROM site_audits WHERE batch = ?", batch)
      : null;
    return { audits, queue: queueCounts(app), batch: progress && progress.total ? { id: batch, total: progress.total, done: progress.done ?? 0, failed: progress.failed ?? 0 } : null };
  });

  r.get('/api/audits/candidates', (ctx) => {
    const leads = all(
      ctx.app.db,
      `SELECT l.id, l.business_name, l.website, l.website_score, l.status, l.do_not_contact,
        (SELECT MAX(created_at) FROM site_audits a WHERE a.lead_id = l.id) AS last_audit_at
       FROM leads l WHERE l.website <> '' AND l.status NOT IN ('won', 'lost') ORDER BY l.website_score IS NOT NULL, l.updated_at DESC LIMIT 500`
    );
    return { leads };
  });

  r.post('/api/audits', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ url: v.str({ max: 500, required: true }), lead_id: v.id() }, ctx.body);
    const url = precheck(b.url);
    if (b.lead_id && !one(app.db, 'SELECT id FROM leads WHERE id = ?', b.lead_id)) throw notFound('Lead not found.');
    const id = tx(app.db, () => {
      const newId = run(app.db, 'INSERT INTO site_audits (url, lead_id, created_at) VALUES (?, ?, ?)', url, b.lead_id, isoNow(app)).lastInsertRowid;
      audit(app.db, isoNow(app), { actor: me, action: 'site_audit_queue', targetType: 'site_audit', targetId: newId, details: { count: 1, mode: 'single' } });
      return newId;
    });
    kickQueue(app);
    return { id };
  });

  r.post('/api/audits/bulk', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ lead_ids: v.arr(v.id({ required: true }), { min: 1, max: AUDIT_BULK_MAX }) }, ctx.body);
    const batch = newBatch();
    const result = tx(app.db, () => {
      let queued = 0;
      const skipped: Array<{ id: number; reason: string }> = [];
      for (const id of [...new Set(b.lead_ids as number[])]) {
        const lead = one<{ id: number; website: string }>(app.db, 'SELECT id, website FROM leads WHERE id = ?', id);
        if (!lead) skipped.push({ id, reason: 'not found' });
        else if (!lead.website) skipped.push({ id, reason: 'no website' });
        else if (one(app.db, "SELECT id FROM site_audits WHERE lead_id = ? AND status IN ('queued', 'running')", id)) skipped.push({ id, reason: 'already queued' });
        else {
          const url = normaliseAuditUrl(lead.website);
          if (!url) skipped.push({ id, reason: 'website address not valid' });
          else {
            run(app.db, 'INSERT INTO site_audits (url, lead_id, batch, created_at) VALUES (?, ?, ?, ?)', url, id, batch, isoNow(app));
            queued++;
          }
        }
      }
      audit(app.db, isoNow(app), { actor: me, action: 'site_audit_queue', targetType: 'site_audit', details: { count: queued, skipped: skipped.length, mode: 'bulk' } });
      return { batch: queued ? batch : '', queued, skipped };
    });
    kickQueue(app);
    return result;
  });

  r.get('/api/audits/:id', (ctx) => {
    const app = ctx.app;
    kickQueue(app);
    const a = one<AuditRow>(app.db, 'SELECT * FROM site_audits WHERE id = ?', paramId(ctx.params.id));
    if (!a) throw notFound('Audit not found.');
    const findings = JSON.parse(a.findings) as AuditFinding[];
    const lead = a.lead_id
      ? (one(app.db, 'SELECT id, business_name, contact_name, phone, status, contact_count, first_contacted_on, whatsapp_opt_in_at, do_not_contact, marketing_withdrawn_at FROM leads WHERE id = ?', a.lead_id) ?? null)
      : null;
    return { audit: { ...a, findings, metrics: JSON.parse(a.metrics) as Record<string, unknown> }, top: topProblems(findings), lead, queue: queueCounts(app) };
  });

  r.post('/api/audits/:id/sent', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    return tx(app.db, () => {
      const a = one<AuditRow>(app.db, 'SELECT * FROM site_audits WHERE id = ?', paramId(ctx.params.id));
      if (!a) throw notFound('Audit not found.');
      const lead = a.lead_id ? one<{ id: number; status: LeadStatus; do_not_contact: number }>(app.db, 'SELECT id, status, do_not_contact FROM leads WHERE id = ?', a.lead_id) : undefined;
      if (!lead) throw badRequest('This audit is not linked to a lead.');
      if (lead.do_not_contact) throw badRequest('This lead is marked do not contact.');
      const now = isoNow(app);
      const move = lead.status === 'new' || lead.status === 'contacted' || lead.status === 'follow_up';
      if (move) run(app.db, "UPDATE leads SET status = 'audit_sent', updated_at = ? WHERE id = ?", now, lead.id);
      logActivity(app, { leadId: lead.id, kind: 'audit', summary: `Website audit report sent (${a.score ?? '-'}/100)`, refType: 'site_audit', refId: a.id });
      if (move) logActivity(app, { leadId: lead.id, kind: 'status', summary: `Status: ${LEAD_STATUS_LABEL[lead.status]} → ${LEAD_STATUS_LABEL.audit_sent}` });
      audit(app.db, now, { actor: me, action: 'site_audit_sent', targetType: 'lead', targetId: lead.id, details: { status: move ? 'audit_sent' : lead.status } });
      return { ok: true, status: move ? 'audit_sent' : lead.status };
    });
  });
}

