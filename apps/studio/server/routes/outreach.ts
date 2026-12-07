// Outreach: "Log contact" for leads and clients (channel, outcome, note; updates contact counts, the timeline
// and the next follow-up from the playbook cadence), the Today list (follow-ups due and leads not contacted
// yet) and the follow-up calendar export (.ics).
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { addDays, isoNow, logActivity, today } from '../util.ts';
import { buildFollowUpsIcs } from '../ics.ts';
import type { FollowUpEvent } from '../ics.ts';
import { getLead } from './leads.ts';
import { CONTACT_CHANNELS, CONTACT_CHANNEL_LABEL, CONTACT_OUTCOMES, CONTACT_OUTCOME_LABEL, suggestNext } from '../../shared/cadence.ts';
import type { CadenceSuggestion, ContactChannel, ContactOutcome } from '../../shared/cadence.ts';
import { LEAD_STATUSES, LEAD_STATUS_LABEL } from '../../shared/constants.ts';

const contactShape = {
  channel: v.enumOf(CONTACT_CHANNELS),
  outcome: v.enumOf(CONTACT_OUTCOMES),
  note: v.str({ max: 1000, oneLine: false }),
  contacted_on: v.date(),
  follow_up_date: v.date(),
  status: v.optEnum(LEAD_STATUSES),
  lost_reason: v.str({ max: 100 }),
  whatsapp_opt_in: v.bool({ default: false }),
  do_not_contact: v.bool({ default: false })
};

interface ContactTarget {
  first_contacted_on: string | null;
  last_contacted_at: string | null;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
}

function contactDate(app: AppContext, value: string | null): string {
  const t = today(app);
  const d = value ?? t;
  if (d > t) throw badRequest('The contact date cannot be in the future.', { contacted_on: 'Use today or an earlier date.' });
  if (d < addDays(t, -365)) throw badRequest('Check the contact date.', { contacted_on: 'Use a date within the last year.' });
  return d;
}

/** Shared column updates for a logged contact. */
function contactUpdate(app: AppContext, target: ContactTarget, on: string, optIn: boolean) {
  const stamp = on === today(app) ? isoNow(app) : `${on}T12:00:00.000Z`;
  return {
    first: target.first_contacted_on && target.first_contacted_on <= on ? target.first_contacted_on : on,
    last: target.last_contacted_at && target.last_contacted_at > stamp ? target.last_contacted_at : stamp,
    optIn: target.whatsapp_opt_in_at ?? (optIn ? on : null)
  };
}

function summaryFor(channel: ContactChannel, outcome: ContactOutcome, note: string, followUp: string | null): string {
  return `${CONTACT_CHANNEL_LABEL[channel]} · ${CONTACT_OUTCOME_LABEL[outcome]}${note ? `: ${note}` : ''}${followUp ? ` (next follow-up ${followUp})` : ''}`;
}

export default function outreachRoutes(r: Router): void {
  r.post('/api/leads/:id/contacts', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const body = (ctx.body && typeof ctx.body === 'object' ? ctx.body : {}) as Record<string, unknown>;
    const b = parse(contactShape, body);
    const result = tx(app.db, () => {
      const lead = getLead(app, id);
      const on = contactDate(app, b.contacted_on);
      const suggestion: CadenceSuggestion = suggestNext({ firstContactOn: lead.first_contacted_on, contactOn: on, outcome: b.outcome, status: lead.status });
      const dnc = b.do_not_contact || b.outcome === 'opted_out' || !!lead.do_not_contact;
      // An explicit follow_up_date (or null) wins; leaving it out applies the cadence suggestion.
      const followUp = dnc ? null : 'follow_up_date' in body ? b.follow_up_date : suggestion.followUpDate;
      // Status: an explicit value wins. Otherwise the suggestion is applied when it only moves a new lead on
      // (new → contacted / follow-up) or the person opted out; "lost" for no response or not interested is
      // only suggested, so the owner confirms it (the Log contact dialog pre-ticks it).
      const auto = suggestion.status && ((lead.status === 'new' && suggestion.status !== 'lost') || b.outcome === 'opted_out') ? suggestion.status : null;
      const status = 'status' in body && b.status ? b.status : (auto ?? lead.status);
      const lostReason = status === 'lost' ? b.lost_reason || (status === suggestion.status ? suggestion.lostReason : lead.lost_reason) || '' : '';
      const u = contactUpdate(app, lead, on, b.whatsapp_opt_in);
      run(
        app.db,
        `UPDATE leads SET contact_count = contact_count + 1, first_contacted_on = ?, last_contacted_at = ?, whatsapp_opt_in_at = ?, do_not_contact = ?,
         follow_up_date = ?, status = ?, lost_reason = ?, updated_at = ? WHERE id = ?`,
        u.first, u.last, u.optIn, dnc, status === 'won' || status === 'lost' ? null : followUp, status, lostReason, isoNow(app), id
      );
      logActivity(app, {
        leadId: id,
        clientId: lead.client_id,
        kind: 'contact',
        channel: b.channel,
        outcome: b.outcome,
        summary: summaryFor(b.channel, b.outcome, b.note, status === 'won' || status === 'lost' ? null : followUp)
      });
      if (status !== lead.status) {
        logActivity(app, { leadId: id, kind: 'status', summary: `Status: ${LEAD_STATUS_LABEL[lead.status]} → ${LEAD_STATUS_LABEL[status]}${lostReason ? ` (${lostReason})` : ''}` });
      }
      if (!lead.whatsapp_opt_in_at && u.optIn) logActivity(app, { leadId: id, kind: 'consent', summary: `WhatsApp opt-in logged (${u.optIn})` });
      if (!lead.do_not_contact && dnc) logActivity(app, { leadId: id, kind: 'status', summary: 'Marked do not contact' });
      audit(app.db, isoNow(app), { actor: me, action: 'contact_log', targetType: 'lead', targetId: id, details: { channel: b.channel, outcome: b.outcome } });
      return { lead: getLead(app, id), suggestion };
    });
    return result;
  });

  r.post('/api/clients/:id/contacts', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const body = (ctx.body && typeof ctx.body === 'object' ? ctx.body : {}) as Record<string, unknown>;
    const b = parse(contactShape, body);
    return tx(app.db, () => {
      const client = one<ContactTarget & { id: number; follow_up_date: string | null }>(app.db, 'SELECT * FROM clients WHERE id = ?', id);
      if (!client) throw notFound('Client not found.');
      const on = contactDate(app, b.contacted_on);
      const suggestion = suggestNext({ firstContactOn: client.first_contacted_on, contactOn: on, outcome: b.outcome, status: null });
      const dnc = b.do_not_contact || b.outcome === 'opted_out' || !!client.do_not_contact;
      const followUp = dnc ? null : 'follow_up_date' in body ? b.follow_up_date : suggestion.followUpDate;
      const u = contactUpdate(app, client, on, b.whatsapp_opt_in);
      run(
        app.db,
        `UPDATE clients SET contact_count = contact_count + 1, first_contacted_on = ?, last_contacted_at = ?, whatsapp_opt_in_at = ?, do_not_contact = ?,
         follow_up_date = ?, updated_at = ? WHERE id = ?`,
        u.first, u.last, u.optIn, dnc, followUp, isoNow(app), id
      );
      logActivity(app, { clientId: id, kind: 'contact', channel: b.channel, outcome: b.outcome, summary: summaryFor(b.channel, b.outcome, b.note, followUp) });
      if (!client.whatsapp_opt_in_at && u.optIn) logActivity(app, { clientId: id, kind: 'consent', summary: `WhatsApp opt-in logged (${u.optIn})` });
      if (!client.do_not_contact && dnc) logActivity(app, { clientId: id, kind: 'status', summary: 'Marked do not contact' });
      audit(app.db, isoNow(app), { actor: me, action: 'contact_log', targetType: 'client', targetId: id, details: { channel: b.channel, outcome: b.outcome } });
      return { client: one(app.db, 'SELECT * FROM clients WHERE id = ?', id), suggestion };
    });
  });

  r.get('/api/today', (ctx) => {
    const app = ctx.app;
    const t = today(app);
    type TodayRow = { type: string; id: number; follow_up_date: string | null; priority: string };
    const leads = all<TodayRow>(
      app.db,
      `SELECT 'lead' AS type, id, business_name, contact_name, phone, status, priority, follow_up_date, contact_count, last_contacted_at,
        first_contacted_on, whatsapp_opt_in_at, marketing_withdrawn_at, NULL AS stage
       FROM leads WHERE follow_up_date IS NOT NULL AND follow_up_date <= ? AND status NOT IN ('won', 'lost') AND do_not_contact = 0`,
      t
    );
    const clients = all<TodayRow>(
      app.db,
      `SELECT 'client' AS type, id, business_name, contact_name, phone, NULL AS status, 'warm' AS priority, follow_up_date, contact_count, last_contacted_at,
        first_contacted_on, whatsapp_opt_in_at, marketing_withdrawn_at, stage
       FROM clients WHERE follow_up_date IS NOT NULL AND follow_up_date <= ? AND stage <> 'lost' AND do_not_contact = 0`,
      t
    );
    const rank = (p: string) => (p === 'hot' ? 0 : p === 'warm' ? 1 : 2);
    const due = [...leads, ...clients]
      .sort((a, b) => String(a.follow_up_date).localeCompare(String(b.follow_up_date)) || rank(a.priority) - rank(b.priority))
      .slice(0, 100);
    const notContacted = all(
      app.db,
      `SELECT 'lead' AS type, id, business_name, contact_name, phone, status, priority, follow_up_date, contact_count, last_contacted_at,
        first_contacted_on, whatsapp_opt_in_at, marketing_withdrawn_at, NULL AS stage
       FROM leads WHERE status = 'new' AND contact_count = 0 AND do_not_contact = 0 AND (follow_up_date IS NULL OR follow_up_date > ?)
       ORDER BY CASE priority WHEN 'hot' THEN 0 WHEN 'warm' THEN 1 ELSE 2 END, created_at LIMIT 50`,
      t
    );
    const upcoming =
      one<{ n: number }>(
        app.db,
        `SELECT (SELECT COUNT(*) FROM leads WHERE follow_up_date > ? AND follow_up_date <= ? AND status NOT IN ('won', 'lost') AND do_not_contact = 0)
          + (SELECT COUNT(*) FROM clients WHERE follow_up_date > ? AND follow_up_date <= ? AND stage <> 'lost' AND do_not_contact = 0) AS n`,
        t,
        addDays(t, 7),
        t,
        addDays(t, 7)
      )?.n ?? 0;
    return { today: t, due, notContacted, upcoming };
  });

  r.post(
    '/api/followups/calendar',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const t = today(app);
      const rows = [
        ...all<{ id: number; business_name: string; phone: string; follow_up_date: string }>(
          app.db,
          "SELECT id, business_name, phone, follow_up_date FROM leads WHERE follow_up_date IS NOT NULL AND status NOT IN ('won', 'lost') AND do_not_contact = 0 ORDER BY follow_up_date LIMIT 500"
        ).map((x) => ({ ...x, kind: 'lead' })),
        ...all<{ id: number; business_name: string; phone: string; follow_up_date: string }>(
          app.db,
          "SELECT id, business_name, phone, follow_up_date FROM clients WHERE follow_up_date IS NOT NULL AND stage <> 'lost' AND do_not_contact = 0 ORDER BY follow_up_date LIMIT 500"
        ).map((x) => ({ ...x, kind: 'client' }))
      ];
      const events: FollowUpEvent[] = rows.map((x) => ({
        uid: `${x.kind}-${x.id}`,
        date: x.follow_up_date < t ? t : x.follow_up_date,
        originalDate: x.follow_up_date,
        name: x.business_name,
        phone: x.phone
      }));
      audit(app.db, isoNow(app), { actor: me, action: 'followups_export', targetType: 'calendar', details: { count: events.length } });
      return rawReply(buildFollowUpsIcs(events, app.now()), 'text/calendar; charset=utf-8', { 'Content-Disposition': `attachment; filename="follow-ups-${t}.ics"` });
    },
    { bodyLimit: 1024 }
  );
}
