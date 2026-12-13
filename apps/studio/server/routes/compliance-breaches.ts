// Breach log (Compliance centre): record an incident, tick each notice as it is sent (with its time), fill
// templates A to D from the record, write up lessons and close. Clocks start at aware_at
// (shared/compliance.ts breachClocks). Audit entries hold ids, kinds and counts, never incident text.
import { all, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { Router } from '../router.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { badRequest, conflict } from '../errors.ts';
import { isoNow } from '../util.ts';
import { breachTemplates, breachView, getBreach } from '../breaches.ts';
import type { BreachRow } from '../breaches.ts';
import { getClient } from './clients.ts';
import { notFuture, when } from '../when.ts';
import { BREACH_DATA, BREACH_ROLES, BREACH_SYSTEMS, NOTICE_COLUMN, NOTICE_KINDS } from '../../shared/compliance.ts';

const breachShape = {
  title: v.str({ max: 120, required: true }),
  description: v.str({ max: 4000, oneLine: false }),
  detected_at: when({ required: true }),
  aware_at: when({ required: true }),
  role: v.enumOf(BREACH_ROLES, { default: 'fiduciary' }),
  client_id: v.id(),
  data_categories: v.arr(v.enumOf(BREACH_DATA), { max: BREACH_DATA.length }),
  systems: v.arr(v.enumOf(BREACH_SYSTEMS), { max: BREACH_SYSTEMS.length }),
  people_affected: v.num({ min: 0, max: 10_000_000, integer: true, default: 0 }),
  cert_in_applies: v.bool({ default: true }),
  extension_requested_at: when(),
  cause: v.str({ max: 4000, oneLine: false }),
  mitigation: v.str({ max: 4000, oneLine: false }),
  remediation: v.str({ max: 4000, oneLine: false }),
  lessons: v.str({ max: 4000, oneLine: false })
};
type BreachInput = ReturnType<typeof parseBreach>;

function parseBreach(body: unknown) {
  const b = parse(breachShape, body);
  if (Date.parse(b.detected_at as string) > Date.parse(b.aware_at as string)) {
    throw badRequest('Detected must be on or before the time you became aware.', { detected_at: 'Must be on or before "became aware".', aware_at: 'Must be on or after "detected".' });
  }
  if (b.role === 'processor' && !b.client_id) throw badRequest('Choose the client whose data or site was affected.', { client_id: 'Choose a client.' });
  return { ...b, data_categories: [...new Set(b.data_categories)], systems: [...new Set(b.systems)] };
}

function checkTimes(nowMs: number, b: BreachInput): void {
  notFuture(nowMs, { detected_at: b.detected_at, aware_at: b.aware_at, extension_requested_at: b.extension_requested_at });
}

export default function registerBreachRoutes(r: Router): void {
  r.get('/api/compliance/breaches', (ctx) => {
    const app = ctx.app;
    const status = ctx.query.get('status') ?? '';
    const rows = all<BreachRow>(
      app.db,
      `SELECT * FROM breaches ${status === 'open' || status === 'closed' ? 'WHERE status = ?' : ''} ORDER BY status = 'open' DESC, aware_at DESC LIMIT 500`,
      ...(status === 'open' || status === 'closed' ? [status] : [])
    );
    return { now: isoNow(app), breaches: rows.map((b) => breachView(app, b)) };
  });

  r.post('/api/compliance/breaches', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parseBreach(ctx.body);
    checkTimes(app.now(), b);
    const id = tx(app.db, () => {
      if (b.client_id) getClient(app, b.client_id);
      const now = isoNow(app);
      const bid = run(
        app.db,
        `INSERT INTO breaches (title, description, detected_at, aware_at, role, client_id, data_categories, systems, people_affected, cert_in_applies,
          extension_requested_at, cause, mitigation, remediation, lessons, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        b.title, b.description, b.detected_at, b.aware_at, b.role, b.client_id, JSON.stringify(b.data_categories), JSON.stringify(b.systems), b.people_affected,
        b.cert_in_applies ? 1 : 0, b.extension_requested_at, b.cause, b.mitigation, b.remediation, b.lessons, now, now
      ).lastInsertRowid;
      audit(app.db, now, { actor: me, action: 'breach_create', targetType: 'breach', targetId: bid, details: { kind: b.role, count: b.people_affected } });
      return bid;
    });
    return { breach: breachView(app, getBreach(app, id)) };
  });

  r.get('/api/compliance/breaches/:id', (ctx) => {
    const app = ctx.app;
    const view = breachView(app, getBreach(app, paramId(ctx.params.id)));
    return { now: isoNow(app), breach: view, templates: breachTemplates(app, view) };
  });

  r.put('/api/compliance/breaches/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parseBreach(ctx.body);
    checkTimes(app.now(), b);
    tx(app.db, () => {
      const old = getBreach(app, id);
      if (old.status === 'closed') throw conflict('This incident is closed. Reopen it to change it.');
      if (b.client_id) getClient(app, b.client_id);
      const now = isoNow(app);
      run(
        app.db,
        `UPDATE breaches SET title = ?, description = ?, detected_at = ?, aware_at = ?, role = ?, client_id = ?, data_categories = ?, systems = ?, people_affected = ?,
          cert_in_applies = ?, extension_requested_at = ?, cause = ?, mitigation = ?, remediation = ?, lessons = ?, updated_at = ? WHERE id = ?`,
        b.title, b.description, b.detected_at, b.aware_at, b.role, b.client_id, JSON.stringify(b.data_categories), JSON.stringify(b.systems), b.people_affected,
        b.cert_in_applies ? 1 : 0, b.extension_requested_at, b.cause, b.mitigation, b.remediation, b.lessons, now, id
      );
      audit(app.db, now, { actor: me, action: 'breach_update', targetType: 'breach', targetId: id, details: { kind: b.role, count: b.people_affected } });
    });
    return { breach: breachView(app, getBreach(app, id)) };
  });

  // Tick (or untick) one notice. "at" is when it was actually sent; it defaults to now.
  r.post('/api/compliance/breaches/:id/notice', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ kind: v.enumOf(NOTICE_KINDS), sent: v.bool(), at: when() }, ctx.body);
    notFuture(app.now(), { at: b.at });
    tx(app.db, () => {
      const old = getBreach(app, id);
      if (old.status === 'closed') throw conflict('This incident is closed. Reopen it to change it.');
      const at = b.sent ? (b.at ?? isoNow(app)) : null;
      if (at && Date.parse(at) < Date.parse(old.detected_at)) throw badRequest('A notice cannot be sent before the incident was detected.', { at: 'Before the incident was detected.' });
      run(app.db, `UPDATE breaches SET ${NOTICE_COLUMN[b.kind]} = ?, updated_at = ? WHERE id = ?`, at, isoNow(app), id);
      audit(app.db, isoNow(app), { actor: me, action: 'breach_notice', targetType: 'breach', targetId: id, details: { kind: b.kind, status: b.sent ? 'sent' : 'cleared' } });
    });
    return { breach: breachView(app, getBreach(app, id)) };
  });

  r.post('/api/compliance/breaches/:id/close', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ lessons: v.str({ max: 4000, oneLine: false, required: true }), remediation: v.str({ max: 4000, oneLine: false }) }, ctx.body);
    tx(app.db, () => {
      const old = getBreach(app, id);
      if (old.status === 'closed') throw conflict('This incident is already closed.');
      const now = isoNow(app);
      run(app.db, "UPDATE breaches SET status = 'closed', closed_at = ?, lessons = ?, remediation = CASE WHEN ? <> '' THEN ? ELSE remediation END, updated_at = ? WHERE id = ?", now, b.lessons, b.remediation, b.remediation, now, id);
      const pending = breachView(app, getBreach(app, id)).clocks.filter((c) => c.applies && c.inForce && !c.sentAt).map((c) => c.kind);
      audit(app.db, now, { actor: me, action: 'breach_close', targetType: 'breach', targetId: id, details: { kind: old.role, tables: pending } });
    });
    return { breach: breachView(app, getBreach(app, id)) };
  });

  r.post('/api/compliance/breaches/:id/reopen', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const old = getBreach(app, id);
      if (old.status !== 'closed') throw conflict('This incident is open.');
      run(app.db, "UPDATE breaches SET status = 'open', closed_at = NULL, updated_at = ? WHERE id = ?", isoNow(app), id);
      audit(app.db, isoNow(app), { actor: me, action: 'breach_reopen', targetType: 'breach', targetId: id });
    });
    return { breach: breachView(app, getBreach(app, id)) };
  });
}
