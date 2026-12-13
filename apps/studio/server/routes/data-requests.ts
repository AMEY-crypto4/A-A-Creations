// Data requests (DPDP rights): logged from the website's data-request form (server/dsr.ts) or by hand from
// email, WhatsApp or a call, then worked through in the Compliance centre: identity check, matching records,
// access export, correction, erasure (exact preview, then a confirm token), consent withdrawal and closing
// with a resolution, on a 30-day clock. Every step lands in dsr_actions and the audit log with counts and
// record ids only. Home's DataRequestsCard reads the list (same {requests, open} shape as before).
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { AuthUser, Ctx, Router } from '../router.ts';
import { emailField, paramId, parse, phoneField, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { badRequest, conflict } from '../errors.ts';
import { isoNow, logActivity, today } from '../util.ts';
import { DSR_TYPE_LABEL, logDataRequest } from '../dsr.ts';
import type { DsrType } from '../dsr.ts';
import { accessExport, erasurePlan, findMatches, getRequest, logDsrAction, planKey, planSummary, requestClock, runErasure } from '../dsr-workflow.ts';
import type { DsrRow } from '../dsr-workflow.ts';
import { withdrawConsent } from '../consent.ts';
import { checkConfirmToken, issueConfirmToken, planHash } from '../confirm.ts';
import { pruneSitePhotos } from '../sitegen/repo.ts';
import { notFuture, when } from '../when.ts';
import { DSR_CHANNELS, DSR_STATUSES, DSR_TYPES, VERIFY_METHODS, VERIFY_METHOD_LABEL, WITHDRAW_SCOPES } from '../../shared/compliance.ts';
import type { DsrChannel, WithdrawChannel } from '../../shared/compliance.ts';

const WITHDRAW_VIA: Record<DsrChannel, WithdrawChannel> = { web: 'website', email: 'email', whatsapp: 'whatsapp', phone: 'phone', in_person: 'in_person', post: 'other', other: 'other' };

function openRequest(ctx: Ctx): DsrRow {
  const r = getRequest(ctx.app, paramId(ctx.params.id));
  if (r.status === 'done' || r.status === 'rejected') throw conflict('This request is closed. Reopen it first.');
  return r;
}

function requireVerified(r: DsrRow): void {
  if (!r.verified_at) throw conflict('Record how you checked who is asking first (Verify identity). Never ask for ID documents.');
}

/** Moves an open request to In progress when work starts on it. */
function started(ctx: Ctx, r: DsrRow): void {
  if (r.status === 'open') run(ctx.app.db, "UPDATE dsr_requests SET status = 'in_progress' WHERE id = ? AND status = 'open'", r.id);
}

const ids = (xs: Array<{ id: number }>) => (xs.length ? xs.map((x) => `#${x.id}`).join(', ') : 'none');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function auditDsr(ctx: Ctx, me: AuthUser, action: string, id: number, details: Record<string, string | number | boolean | string[] | null>): void {
  audit(ctx.app.db, isoNow(ctx.app), { actor: me, action, targetType: 'data_request', targetId: id, details });
}

export default function dataRequestRoutes(r: Router): void {
  r.get('/api/data-requests', (ctx) => {
    const app = ctx.app;
    const status = ctx.query.get('status') ?? 'open';
    const filter = (DSR_STATUSES as readonly string[]).includes(status) ? 'WHERE status = ?' : status === 'active' ? "WHERE status IN ('open', 'in_progress')" : '';
    const rows = all<{ id: number; request_type: DsrType; received_at: string; name: string; phone: string; email: string; message: string; status: string;
      matched_leads: number; matched_clients: number; channel: DsrChannel; resolved_at: string | null; verified_at: string | null; scrubbed_at: string | null }>(
      app.db,
      `SELECT id, request_type, received_at, name, phone, email, message, status, matched_leads, matched_clients, channel, resolved_at, verified_at, scrubbed_at
       FROM dsr_requests ${filter} ORDER BY received_at DESC, id DESC LIMIT 500`,
      ...(filter.includes('?') ? [status] : [])
    );
    const open = one<{ n: number }>(app.db, "SELECT COUNT(*) AS n FROM dsr_requests WHERE status IN ('open', 'in_progress')")?.n ?? 0;
    return { requests: rows.map((x) => ({ ...x, label: DSR_TYPE_LABEL[x.request_type], ...requestClock(app, x) })), open };
  });

  r.post('/api/data-requests', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(
      {
        request_type: v.enumOf(DSR_TYPES),
        channel: v.enumOf(DSR_CHANNELS),
        received_at: when({ required: true }),
        name: v.str({ max: 100 }),
        phone: phoneField,
        email: emailField,
        message: v.str({ max: 2000, oneLine: false })
      },
      ctx.body
    );
    notFuture(app.now(), { received_at: b.received_at });
    if (!b.phone && !b.email) throw badRequest('Add the phone number or email the request came from.', { phone: 'Phone or email needed.', email: 'Phone or email needed.' });
    const out = tx(app.db, () => {
      const res = logDataRequest(app, {
        request_type: b.request_type, received_at: b.received_at as string, name: b.name, phone: b.phone, email: b.email, message: b.message,
        form_name: '', source_page: '', notice_version: '', channel: b.channel
      });
      if (!res.inserted) throw conflict('This request is already logged (same person, type and time).');
      const withdrawn = res.withdrawnLeads + res.withdrawnClients;
      logDsrAction(app, res.id, 'logged', `Logged from ${b.channel.replace('_', ' ')}${withdrawn ? `; marketing consent withdrawn on ${plural(res.withdrawnLeads, 'lead')} and ${plural(res.withdrawnClients, 'client')}` : ''}`, me.id);
      auditDsr(ctx, me, 'dsr_create', res.id, { kind: b.request_type, method: b.channel, count: withdrawn });
      return res;
    });
    return { id: out.id, withdrawn: { leads: out.withdrawnLeads, clients: out.withdrawnClients } };
  });

  r.get('/api/data-requests/:id', (ctx) => {
    const app = ctx.app;
    const req = getRequest(app, paramId(ctx.params.id));
    const actions = all(app.db, 'SELECT id, at, action, summary FROM dsr_actions WHERE dsr_id = ? ORDER BY at, id', req.id);
    return {
      request: { ...req, label: DSR_TYPE_LABEL[req.request_type], verification_label: VERIFY_METHOD_LABEL[req.verification_method as keyof typeof VERIFY_METHOD_LABEL] ?? '' },
      clock: requestClock(app, req),
      matches: findMatches(app, req),
      actions,
      today: today(app)
    };
  });

  r.post('/api/data-requests/:id/status', (ctx) => {
    const me = currentUser(ctx);
    const b = parse({ status: v.enumOf(['open', 'in_progress'] as const) }, ctx.body);
    tx(ctx.app.db, () => {
      const req = getRequest(ctx.app, paramId(ctx.params.id));
      if (req.scrubbed_at) throw conflict('This request was scrubbed under the retention rules and cannot be reopened.');
      const reopening = req.status === 'done' || req.status === 'rejected';
      run(ctx.app.db, `UPDATE dsr_requests SET status = ?${reopening ? ', resolved_at = NULL' : ''} WHERE id = ?`, b.status, req.id);
      logDsrAction(ctx.app, req.id, reopening ? 'reopened' : 'status', reopening ? 'Reopened' : `Marked ${b.status.replace('_', ' ')}`, me.id);
      auditDsr(ctx, me, 'dsr_status', req.id, { from: req.status, to: b.status });
    });
    return { ok: true };
  });

  r.post('/api/data-requests/:id/verify', (ctx) => {
    const me = currentUser(ctx);
    const b = parse({ method: v.enumOf(VERIFY_METHODS) }, ctx.body);
    tx(ctx.app.db, () => {
      const req = openRequest(ctx);
      run(ctx.app.db, 'UPDATE dsr_requests SET verified_at = ?, verification_method = ? WHERE id = ?', isoNow(ctx.app), b.method, req.id);
      started(ctx, req);
      logDsrAction(ctx.app, req.id, 'verified', `Identity checked: ${VERIFY_METHOD_LABEL[b.method].toLowerCase()}`, me.id);
      auditDsr(ctx, me, 'dsr_verify', req.id, { method: b.method });
    });
    return { ok: true };
  });

  r.post('/api/data-requests/:id/export', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const body = tx(app.db, () => {
      const req = openRequest(ctx);
      requireVerified(req);
      const data = accessExport(app, req);
      const counts = { leads: (data.leads as unknown[]).length, clients: (data.clients as unknown[]).length };
      started(ctx, req);
      logDsrAction(app, req.id, 'export', `Access export created (${plural(counts.leads, 'lead')}, ${plural(counts.clients, 'client')})`, me.id);
      auditDsr(ctx, me, 'dsr_export', req.id, { count: counts.leads + counts.clients, format: 'json' });
      return `${JSON.stringify(data, null, 2)}\n`;
    });
    return rawReply(body, 'application/json; charset=utf-8', { 'Content-Disposition': `attachment; filename="data-request-${paramId(ctx.params.id)}-export.json"` });
  });

  r.post('/api/data-requests/:id/correct', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(
      {
        target_type: v.enumOf(['lead', 'client'] as const),
        target_id: v.id({ required: true }),
        business_name: v.str({ max: 120 }),
        contact_name: v.str({ max: 100 }),
        phone: phoneField,
        email: emailField
      },
      ctx.body
    );
    const fields = (['business_name', 'contact_name', 'phone', 'email'] as const).filter((f) => (ctx.body as Record<string, unknown>)[f] !== undefined);
    if (!fields.length) throw badRequest('Change at least one field.');
    if (fields.includes('business_name') && !b.business_name) throw badRequest('The business name cannot be empty.', { business_name: 'Required.' });
    tx(app.db, () => {
      const req = openRequest(ctx);
      requireVerified(req);
      const m = findMatches(app, req);
      const pool = b.target_type === 'lead' ? m.leads : m.clients;
      if (!pool.some((x) => x.id === b.target_id)) throw conflict('That record does not match this request (same phone or email).');
      const table = b.target_type === 'lead' ? 'leads' : 'clients';
      run(app.db, `UPDATE ${table} SET ${fields.map((f) => `${f} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...fields.map((f) => b[f]), isoNow(app), b.target_id);
      logActivity(app, { ...(b.target_type === 'lead' ? { leadId: b.target_id as number } : { clientId: b.target_id as number }), kind: 'status', summary: `Details corrected (data request #${req.id}): ${fields.join(', ')}` });
      started(ctx, req);
      logDsrAction(app, req.id, 'correct', `Corrected ${b.target_type} #${b.target_id}: ${fields.join(', ')}`, me.id);
      auditDsr(ctx, me, 'dsr_correct', req.id, { kind: b.target_type, to: String(b.target_id), fields: [...fields] });
    });
    return { ok: true };
  });

  r.post('/api/data-requests/:id/erasure/preview', (ctx) => {
    const app = ctx.app;
    const req = openRequest(ctx);
    requireVerified(req);
    const plan = erasurePlan(app, req);
    const summary = planSummary(plan);
    const any = summary.leads + summary.clients + summary.restricted > 0;
    return { plan, summary, confirm: any ? issueConfirmToken('dsr_erasure', req.id, planHash(planKey(plan)), app.now()) : null };
  });

  r.post('/api/data-requests/:id/erasure', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ token: v.str({ max: 100, required: true }) }, ctx.body);
    const summary = tx(app.db, () => {
      const req = openRequest(ctx);
      requireVerified(req);
      const plan = erasurePlan(app, req);
      checkConfirmToken(b.token, 'dsr_erasure', req.id, planHash(planKey(plan)), app.now());
      runErasure(app, req.id, plan);
      const s = planSummary(plan);
      started(ctx, req);
      logDsrAction(
        app, req.id, 'erasure',
        `Erased ${plural(s.leads, 'lead')} (${ids(plan.leads)}) and ${plural(s.clients, 'client')} (${ids(plan.clients)}); personal details cleared on ${plural(s.restricted, 'client')} kept for tax or contract (${ids(plan.restricted)}); ${plural(s.timeline, 'timeline entry', 'timeline entries')} removed`,
        me.id
      );
      auditDsr(ctx, me, 'dsr_erasure', req.id, {
        count: s.leads + s.clients + s.restricted, rows: s.timeline,
        tables: [...plan.leads.map((x) => `lead:${x.id}`), ...plan.clients.map((x) => `client:${x.id}`), ...plan.restricted.map((x) => `client_restricted:${x.id}`)]
      });
      return s;
    });
    pruneSitePhotos(app);
    return { summary };
  });

  r.post('/api/data-requests/:id/withdraw', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ scope: v.enumOf(WITHDRAW_SCOPES) }, ctx.body);
    const changed = tx(app.db, () => {
      const req = openRequest(ctx);
      const m = findMatches(app, req);
      if (!m.leads.length && !m.clients.length) throw conflict('No lead or client matches this phone or email.');
      const via = WITHDRAW_VIA[req.channel] ?? 'other';
      let n = 0;
      for (const l of m.leads) n += withdrawConsent(app, { subjectType: 'lead', subjectId: l.id, scope: b.scope, channel: via, at: req.received_at, dsrId: req.id });
      for (const c of m.clients) n += withdrawConsent(app, { subjectType: 'client', subjectId: c.id, scope: b.scope, channel: via, at: req.received_at, dsrId: req.id });
      started(ctx, req);
      logDsrAction(app, req.id, 'withdraw', `${b.scope === 'all' ? 'Marketing withdrawn and marked do not contact' : 'Marketing consent withdrawn'} on leads ${ids(m.leads)} and clients ${ids(m.clients)} (${plural(n, 'record')} changed)`, me.id);
      auditDsr(ctx, me, 'dsr_withdraw', req.id, { kind: b.scope, count: n });
      return n;
    });
    return { changed };
  });

  r.post('/api/data-requests/:id/close', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ status: v.enumOf(['done', 'rejected'] as const), resolution: v.str({ max: 2000, oneLine: false, required: true }) }, ctx.body);
    tx(app.db, () => {
      const req = openRequest(ctx);
      const now = isoNow(app);
      run(app.db, 'UPDATE dsr_requests SET status = ?, resolution = ?, resolved_at = ? WHERE id = ?', b.status, b.resolution, now, req.id);
      const clock = requestClock(app, req);
      logDsrAction(app, req.id, 'closed', `${b.status === 'done' ? 'Closed as done' : 'Refused'} ${clock.days_left >= 0 ? `with ${plural(clock.days_left, 'day')} to spare` : `${plural(-clock.days_left, 'day')} late`}`, me.id);
      auditDsr(ctx, me, 'dsr_close', req.id, { status: b.status, count: clock.days_left });
    });
    return { ok: true };
  });
}
