// Compliance centre: what's due, the consent register (with recorded withdrawals), retention (dry run, then a
// confirmed purge), the ISMS quarterly self-review and the printable documents. The breach log lives in
// compliance-breaches.ts and rights requests in data-requests.ts. Destructive steps need a preview token
// (server/confirm.ts) and write audit entries with counts and ids only.
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { Router } from '../router.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { badRequest } from '../errors.ts';
import { toCsv } from '../csv.ts';
import { isoNow, today } from '../util.ts';
import { checkConfirmToken, issueConfirmToken, planHash } from '../confirm.ts';
import { pruneSitePhotos } from '../sitegen/repo.ts';
import { notFuture, when } from '../when.ts';
import { consentRegister, filterRegister, registerCsvRows, withdrawConsent } from '../consent.ts';
import { RULES, countsOf, retentionKey, retentionPlan, ruleMonths, runPurge, saveRuleMonths } from '../retention.ts';
import { breachView } from '../breaches.ts';
import type { BreachRow } from '../breaches.ts';
import { requestClock } from '../dsr-workflow.ts';
import type { DsrRow } from '../dsr-workflow.ts';
import { buildDoc } from '../compliance-docs.ts';
import { getClient } from './clients.ts';
import registerBreachRoutes from './compliance-breaches.ts';
import {
  CONSENT_PURPOSES,
  CONSENT_STATUSES,
  DOC_KINDS,
  DOC_NEEDS_CLIENT,
  DSR_TYPE_LABEL,
  REVIEW_EVERY_MONTHS,
  REVIEW_ITEMS,
  WITHDRAW_CHANNELS,
  WITHDRAW_SCOPES
} from '../../shared/compliance.ts';
import type { DocKind, RetentionRuleId } from '../../shared/compliance.ts';

/** Calendar months after a YYYY-MM-DD date. */
function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

interface ReviewRow {
  id: number;
  done_on: string;
  items: string;
  restore_tested_on: string | null;
  notes: string;
  created_at: string;
}

function reviewStatus(dbRows: ReviewRow[], t: string) {
  const last = dbRows[0] ?? null;
  const items = REVIEW_ITEMS.map((i) => ({ ...i, last_done: dbRows.find((r) => (JSON.parse(r.items) as string[]).includes(i.id))?.done_on ?? null }));
  const nextDue = last ? addMonths(last.done_on, REVIEW_EVERY_MONTHS) : t;
  return { last_done_on: last?.done_on ?? null, next_due_on: nextDue, overdue: nextDue <= t, items };
}

const filterShape = { purpose: v.optEnum(CONSENT_PURPOSES), status: v.optEnum(CONSENT_STATUSES), subject: v.optEnum(['lead', 'client', 'erased'] as const), q: v.str({ max: 100 }) };
const toFilter = (f: { purpose: string | null; status: string | null; subject: string | null; q: string }) => ({ purpose: f.purpose ?? '', status: f.status ?? '', subject: f.subject ?? '', q: f.q });

export default function complianceRoutes(r: Router): void {
  r.get('/api/compliance/overview', (ctx) => {
    const app = ctx.app;
    const t = today(app);
    const open = all<DsrRow>(app.db, "SELECT * FROM dsr_requests WHERE status IN ('open', 'in_progress') ORDER BY received_at");
    const requests = open.map((x) => ({ id: x.id, request_type: x.request_type, label: DSR_TYPE_LABEL[x.request_type], channel: x.channel, received_at: x.received_at, status: x.status, ...requestClock(app, x) }));
    const breaches = all<BreachRow>(app.db, "SELECT * FROM breaches WHERE status = 'open' ORDER BY aware_at DESC").map((b) => breachView(app, b));
    const plan = retentionPlan(app);
    const lastPurge = one<{ at: string }>(app.db, "SELECT at FROM retention_runs WHERE mode = 'purge' ORDER BY id DESC LIMIT 1")?.at ?? null;
    const reviews = all<ReviewRow>(app.db, "SELECT * FROM reviews WHERE kind = 'isms_quarterly' ORDER BY done_on DESC, id DESC LIMIT 40");
    const reg = consentRegister(app);
    return {
      now: isoNow(app),
      today: t,
      requests,
      breaches: breaches.map((b) => ({ id: b.id, title: b.title, aware_at: b.aware_at, role: b.role, clocks: b.clocks })),
      retention: { total: plan.total, last_purge_at: lastPurge, rules: plan.rules.filter((x) => x.count).map((x) => ({ id: x.id, label: x.label, count: x.count })) },
      review: reviewStatus(reviews, t),
      consent: { given: reg.filter((x) => x.status === 'given').length, withdrawn: reg.filter((x) => x.status === 'withdrawn').length }
    };
  });

  // ----------------------------------------------------------------------------------------- consent

  r.get('/api/compliance/consent', (ctx) => {
    const q = ctx.query;
    const f = parse(filterShape, { purpose: q.get('purpose') ?? '', status: q.get('status') ?? '', subject: q.get('subject') ?? '', q: q.get('q') ?? '' });
    const everything = consentRegister(ctx.app);
    const rows = filterRegister(everything, toFilter(f));
    return { rows: rows.slice(0, 2000), total: rows.length, all: everything.length };
  });

  r.post('/api/compliance/consent/export', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const f = parse(filterShape, ctx.body ?? {});
    const rows = filterRegister(consentRegister(app), toFilter(f));
    audit(app.db, isoNow(app), { actor: me, action: 'consent_export', targetType: 'consent', details: { count: rows.length, format: 'csv' } });
    return rawReply(toCsv(registerCsvRows(rows)), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="consent-register-${today(app)}.csv"` });
  });

  r.post('/api/compliance/consent/withdraw', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(
      { subject_type: v.enumOf(['lead', 'client'] as const), subject_id: v.id({ required: true }), scope: v.enumOf(WITHDRAW_SCOPES), channel: v.enumOf(WITHDRAW_CHANNELS), at: when() },
      ctx.body
    );
    notFuture(app.now(), { at: b.at });
    const changed = tx(app.db, () => {
      const n = withdrawConsent(app, { subjectType: b.subject_type, subjectId: b.subject_id as number, scope: b.scope, channel: b.channel, at: b.at ?? isoNow(app), dsrId: null });
      audit(app.db, isoNow(app), { actor: me, action: 'consent_withdraw', targetType: b.subject_type, targetId: b.subject_id as number, details: { kind: b.scope, method: b.channel, count: n } });
      return n;
    });
    return { changed };
  });

  // ----------------------------------------------------------------------------------------- retention

  r.get('/api/compliance/retention', (ctx) => {
    const app = ctx.app;
    const runs = all<{ id: number; at: string; mode: string; counts: string; total: number }>(app.db, 'SELECT id, at, mode, counts, total FROM retention_runs ORDER BY id DESC LIMIT 12');
    return { plan: retentionPlan(app), runs: runs.map((x) => ({ ...x, counts: JSON.parse(x.counts) as Record<string, number> })) };
  });

  r.put('/api/compliance/retention/rules', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const shape = Object.fromEntries(RULES.map((x) => [x.id, v.num({ min: x.min, max: x.max, integer: true, required: true })]));
    const months = parse({ months: v.obj(shape) }, ctx.body).months as Record<RetentionRuleId, number>;
    tx(app.db, () => {
      const before = ruleMonths(app);
      saveRuleMonths(app, months);
      const changed = RULES.filter((x) => before[x.id] !== months[x.id]).map((x) => x.id);
      audit(app.db, isoNow(app), { actor: me, action: 'retention_rules', targetType: 'settings', details: { fields: changed } });
    });
    return { months: ruleMonths(app) };
  });

  r.post('/api/compliance/retention/preview', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const plan = retentionPlan(app);
    const counts = countsOf(plan);
    tx(app.db, () => {
      run(app.db, "INSERT INTO retention_runs (at, mode, counts, total, actor_id) VALUES (?, 'dry_run', ?, ?, ?)", isoNow(app), JSON.stringify(counts), plan.total, me.id);
      audit(app.db, isoNow(app), { actor: me, action: 'retention_preview', targetType: 'retention', details: { mode: 'dry_run', count: plan.total } });
    });
    const confirm = plan.total ? issueConfirmToken('retention_purge', 'all', planHash(retentionKey(plan)), app.now()) : null;
    return { plan, confirm };
  });

  r.post('/api/compliance/retention/purge', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ token: v.str({ max: 100, required: true }) }, ctx.body);
    const result = tx(app.db, () => {
      const plan = retentionPlan(app);
      checkConfirmToken(b.token, 'retention_purge', 'all', planHash(retentionKey(plan)), app.now());
      if (!plan.total) throw badRequest('Nothing is due for removal.');
      runPurge(app, plan);
      const counts = countsOf(plan);
      const now = isoNow(app);
      run(app.db, "INSERT INTO retention_runs (at, mode, counts, total, actor_id) VALUES (?, 'purge', ?, ?, ?)", now, JSON.stringify(counts), plan.total, me.id);
      audit(app.db, now, { actor: me, action: 'retention_purge', targetType: 'retention', details: { mode: 'purge', count: plan.total, ...counts } });
      return { counts, total: plan.total };
    });
    pruneSitePhotos(app);
    return result;
  });

  // ----------------------------------------------------------------------------------------- ISMS reviews

  r.get('/api/compliance/reviews', (ctx) => {
    const app = ctx.app;
    const rows = all<ReviewRow>(app.db, "SELECT * FROM reviews WHERE kind = 'isms_quarterly' ORDER BY done_on DESC, id DESC LIMIT 40");
    return { status: reviewStatus(rows, today(app)), reviews: rows.map((x) => ({ ...x, items: JSON.parse(x.items) as string[] })) };
  });

  r.post('/api/compliance/reviews', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const ids = REVIEW_ITEMS.map((i) => i.id);
    const b = parse(
      { done_on: v.date({ required: true }), items: v.arr(v.enumOf(ids), { max: ids.length }), restore_tested_on: v.date(), notes: v.str({ max: 2000, oneLine: false }) },
      ctx.body
    );
    const t = today(app);
    if ((b.done_on as string) > t || (b.restore_tested_on && b.restore_tested_on > t)) throw badRequest('Dates cannot be in the future.');
    const items = [...new Set(b.items)];
    const id = tx(app.db, () => {
      const rid = run(app.db, "INSERT INTO reviews (kind, done_on, items, restore_tested_on, notes, created_at) VALUES ('isms_quarterly', ?, ?, ?, ?, ?)", b.done_on, JSON.stringify(items), b.restore_tested_on, b.notes, isoNow(app)).lastInsertRowid;
      audit(app.db, isoNow(app), { actor: me, action: 'review_record', targetType: 'review', targetId: rid, details: { count: items.length } });
      return rid;
    });
    return { id, nextDue: addMonths(b.done_on as string, REVIEW_EVERY_MONTHS) };
  });

  // ----------------------------------------------------------------------------------------- documents

  r.get('/api/compliance/documents/:kind', (ctx) => {
    const app = ctx.app;
    const kind = ctx.params.kind as DocKind;
    if (!(DOC_KINDS as readonly string[]).includes(kind)) throw badRequest('Unknown document.');
    const raw = ctx.query.get('client_id');
    const client = raw ? getClient(app, paramId(raw)) : null;
    if (DOC_NEEDS_CLIENT[kind] && !client) throw badRequest('Choose a client first.', { client_id: 'Choose a client.' });
    return { doc: buildDoc(app, kind, client) };
  });

  registerBreachRoutes(r);
}
