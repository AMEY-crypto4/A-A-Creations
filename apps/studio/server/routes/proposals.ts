// Proposals: create from a client and an optional quote, edit (a sent version is never changed: saving makes
// a new version), status draft → sent → accepted / declined with the date accepted, print data with the
// WhatsApp accept link and its QR code. Agreements are in proposals-agreements.ts.
import { pricing } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { paramId, parse, v } from '../validate.ts';
import type { Output } from '../validate.ts';
import { audit } from '../audit.ts';
import { badRequest, conflict } from '../errors.ts';
import { isoNow, logActivity, today } from '../util.ts';
import { MAX_UNIT_PAISE, billToSnapshot, formatPaise, sellerSnapshot } from '../billing.ts';
import { qrDataUrl } from '../qr.ts';
import { getClient } from './clients.ts';
import { getQuote } from './quotes.ts';
import type { QuoteRow } from './quotes.ts';
import {
  CARE_PLAN_IDS, acceptLink, buildContent, carePlans, defaultInput, getProposal, getVersion, inputFromContent, listVersions, nextSeriesNumber, versionContent
} from '../proposals.ts';
import type { ProposalRow } from '../proposals.ts';
import registerAgreementRoutes from './proposals-agreements.ts';
import { PROPOSAL_STATUS_LABEL } from '../../shared/proposals.ts';
import type { ProposalInput, ProposalStatus } from '../../shared/proposals.ts';

const line = v.str({ max: 300, required: true });
export const inputShape = {
  title: v.str({ max: 120, required: true }),
  problem: v.str({ max: 3000, oneLine: false }),
  scope: v.arr(line, { max: 40 }),
  timeline: v.arr(v.obj({ title: v.str({ max: 160, required: true }), when: v.str({ max: 80 }) }), { max: 20 }),
  delivery: v.str({ max: 80 }),
  not_included: v.arr(line, { max: 20 }),
  care_plan_ids: v.arr(v.enumOf(CARE_PLAN_IDS), { max: CARE_PLAN_IDS.length }),
  why: v.arr(line, { max: 12 }),
  next_steps: v.arr(line, { max: 12 }),
  manual_fee_paise: v.optNum({ min: 0, max: MAX_UNIT_PAISE, integer: true })
};

function toInput(b: Output<typeof inputShape>, hasQuote: boolean): ProposalInput {
  if (!hasQuote && !(b.manual_fee_paise && b.manual_fee_paise > 0)) throw badRequest('Link a quote or enter the fee.', { manual_fee_paise: 'Enter the fee, or link a quote.' });
  return { ...b, care_plan_ids: [...new Set(b.care_plan_ids)], manual_fee_paise: hasQuote ? null : b.manual_fee_paise };
}

/** The quote a proposal prices from, if it still exists and belongs to the client. */
function linkedQuote(app: AppContext, p: { quote_id: number | null; client_id: number }): QuoteRow | null {
  if (!p.quote_id) return null;
  const q = one<QuoteRow>(app.db, 'SELECT * FROM quotes WHERE id = ?', p.quote_id);
  return q && q.client_id === p.client_id ? q : null;
}

const TRANSITIONS: Record<ProposalStatus, ProposalStatus[]> = {
  draft: ['sent', 'accepted', 'declined'],
  sent: ['accepted', 'declined', 'draft'],
  accepted: ['draft'],
  declined: ['draft']
};

/** True once the proposal's agreement has been accepted (its text is frozen). */
function agreementLocked(app: AppContext, proposalId: number): boolean {
  const g = one<{ n: number }>(app.db, 'SELECT COUNT(*) AS n FROM agreements WHERE proposal_id = ? AND accepted_snapshot IS NOT NULL', proposalId);
  return !!g && g.n > 0;
}

function summary(app: AppContext, p: ProposalRow) {
  const v = getVersion(app, p.id, p.current_version);
  const agreement = one<{ id: number; number: string; status: string }>(app.db, 'SELECT id, number, status FROM agreements WHERE proposal_id = ?', p.id) ?? null;
  return { ...p, title: versionContent(v).title, total: versionContent(v).price.total, agreement };
}

export default function proposalRoutes(r: Router): void {
  r.get('/api/proposals', (ctx) => {
    const app = ctx.app;
    const clientId = Number(ctx.query.get('client_id') ?? 0);
    const status = ctx.query.get('status') ?? '';
    const where: string[] = [];
    const params: Array<string | number> = [];
    if (Number.isSafeInteger(clientId) && clientId > 0) {
      where.push('p.client_id = ?');
      params.push(clientId);
    }
    if (status in TRANSITIONS) {
      where.push('p.status = ?');
      params.push(status);
    }
    const rows = all<ProposalRow & { client_name: string; quote_number: string | null; content: string; agreement_id: number | null; agreement_number: string | null; agreement_status: string | null }>(
      app.db,
      `SELECT p.*, c.business_name AS client_name, q.number AS quote_number, v.content, g.id AS agreement_id, g.number AS agreement_number, g.status AS agreement_status
       FROM proposals p JOIN clients c ON c.id = p.client_id LEFT JOIN quotes q ON q.id = p.quote_id
       JOIN proposal_versions v ON v.proposal_id = p.id AND v.version = p.current_version LEFT JOIN agreements g ON g.proposal_id = p.id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.id DESC LIMIT 1000`,
      ...params
    );
    return {
      proposals: rows.map(({ content, ...p }) => {
        const c = JSON.parse(content) as { title: string; price: { total: number } };
        return { ...p, title: c.title, total: c.price.total };
      })
    };
  });

  r.get('/api/proposals/defaults', (ctx) => {
    const app = ctx.app;
    const client = getClient(app, paramId(ctx.query.get('client_id') ?? ''));
    const qid = ctx.query.get('quote_id');
    const quote = qid ? getQuote(app, paramId(qid)) : null;
    if (quote && quote.client_id !== client.id) throw badRequest('That quote belongs to another client.');
    const input = defaultInput(app, client, quote);
    return {
      input,
      price: quote ? buildContent(app, client, quote, input).price : null,
      client: { id: client.id, business_name: client.business_name, contact_name: client.contact_name },
      quote: quote ? { id: quote.id, number: quote.number, status: quote.status, total: quote.total } : null,
      carePlans: carePlans(CARE_PLAN_IDS),
      depositPercent: pricing.terms.depositPercent
    };
  });

  r.post('/api/proposals', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const head = parse({ client_id: v.id({ required: true }), quote_id: v.id() }, { client_id: (ctx.body as Record<string, unknown> | null)?.client_id, quote_id: (ctx.body as Record<string, unknown> | null)?.quote_id });
    const b = parse(inputShape, ctx.body);
    const id = tx(app.db, () => {
      const client = getClient(app, head.client_id as number);
      const quote = head.quote_id ? getQuote(app, head.quote_id) : null;
      if (quote && quote.client_id !== client.id) throw badRequest('That quote belongs to another client.', { quote_id: 'Choose a quote for this client.' });
      const input = toInput(b, !!quote);
      const content = buildContent(app, client, quote, input);
      const number = nextSeriesNumber(app, 'proposal');
      const now = isoNow(app);
      const pid = run(app.db, "INSERT INTO proposals (number, client_id, quote_id, status, current_version, created_at, updated_at) VALUES (?, ?, ?, 'draft', 1, ?, ?)", number, client.id, quote?.id ?? null, now, now).lastInsertRowid;
      run(app.db, 'INSERT INTO proposal_versions (proposal_id, version, content, created_at, updated_at) VALUES (?, 1, ?, ?, ?)', pid, JSON.stringify(content), now, now);
      logActivity(app, { clientId: client.id, kind: 'proposal', summary: `Proposal ${number} drafted (${formatPaise(content.price.total)})`, refType: 'proposal', refId: pid });
      audit(app.db, now, { actor: me, action: 'proposal_create', targetType: 'proposal', targetId: pid, details: { number, amount_paise: content.price.total } });
      return pid;
    });
    return { proposal: getProposal(app, id) };
  });

  r.get('/api/proposals/:id', (ctx) => {
    const app = ctx.app;
    const p = getProposal(app, paramId(ctx.params.id));
    const want = Number(ctx.query.get('version') ?? p.current_version);
    const ver = getVersion(app, p.id, Number.isInteger(want) && want > 0 ? want : p.current_version);
    const content = versionContent(ver);
    const client = getClient(app, p.client_id);
    const quote = linkedQuote(app, p);
    return {
      proposal: summary(app, p),
      version: { version: ver.version, sent_at: ver.sent_at, created_at: ver.created_at, updated_at: ver.updated_at, current: ver.version === p.current_version },
      content,
      input: inputFromContent(content),
      versions: listVersions(app, p.id),
      client: { id: client.id, business_name: client.business_name, contact_name: client.contact_name, phone: client.phone, state: client.state },
      quote: quote ? { id: quote.id, number: quote.number, status: quote.status, total: quote.total, changed: quote.total !== content.price.total } : null,
      carePlans: carePlans(CARE_PLAN_IDS),
      acceptLink: acceptLink(app, p.number, ver.version, content.price.total),
      // An accepted agreement keeps the proposal accepted, so do not offer "Back to draft" then.
      transitions: p.status === 'accepted' && agreementLocked(app, p.id) ? [] : TRANSITIONS[p.status],
      // Saving a sent version makes a new one; an accepted proposal is reopened first.
      saveMakesNewVersion: !!getVersion(app, p.id, p.current_version).sent_at
    };
  });

  r.put('/api/proposals/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse(inputShape, ctx.body);
    const made = tx(app.db, () => {
      const p = getProposal(app, id);
      if (p.status === 'accepted') throw conflict('An accepted proposal cannot be changed. Move it back to Draft first (only if its agreement is not accepted).');
      const client = getClient(app, p.client_id);
      const quote = linkedQuote(app, p);
      const content = buildContent(app, client, quote, toInput(b, !!quote));
      const cur = getVersion(app, p.id, p.current_version);
      const now = isoNow(app);
      if (!cur.sent_at) {
        run(app.db, 'UPDATE proposal_versions SET content = ?, updated_at = ? WHERE id = ?', JSON.stringify(content), now, cur.id);
        run(app.db, "UPDATE proposals SET status = CASE WHEN status = 'declined' THEN 'draft' ELSE status END, declined_at = NULL, updated_at = ? WHERE id = ?", now, p.id);
        return p.current_version;
      }
      const next = p.current_version + 1;
      run(app.db, 'INSERT INTO proposal_versions (proposal_id, version, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', p.id, next, JSON.stringify(content), now, now);
      run(app.db, "UPDATE proposals SET current_version = ?, status = 'draft', declined_at = NULL, updated_at = ? WHERE id = ?", next, now, p.id);
      logActivity(app, { clientId: p.client_id, kind: 'proposal', summary: `Proposal ${p.number} version ${next} drafted (${formatPaise(content.price.total)})`, refType: 'proposal', refId: p.id });
      audit(app.db, now, { actor: me, action: 'proposal_version', targetType: 'proposal', targetId: p.id, details: { number: p.number, version: next } });
      return next;
    });
    return { proposal: getProposal(app, id), version: made };
  });

  r.post('/api/proposals/:id/status', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ status: v.enumOf(['draft', 'sent', 'accepted', 'declined'] as const), accepted_on: v.date() }, ctx.body);
    tx(app.db, () => {
      const p = getProposal(app, id);
      if (!TRANSITIONS[p.status].includes(b.status)) throw conflict(`A ${PROPOSAL_STATUS_LABEL[p.status].toLowerCase()} proposal cannot be marked ${PROPOSAL_STATUS_LABEL[b.status].toLowerCase()}.`);
      const now = isoNow(app);
      const t = today(app);
      if (b.status === 'draft' && p.status === 'accepted' && agreementLocked(app, id)) {
        throw conflict('The agreement for this proposal is accepted, so the proposal stays accepted.');
      }
      if (b.status === 'sent' || b.status === 'accepted') run(app.db, 'UPDATE proposal_versions SET sent_at = COALESCE(sent_at, ?) WHERE proposal_id = ? AND version = ?', now, id, p.current_version);
      if (b.status === 'sent') run(app.db, "UPDATE proposals SET status = 'sent', sent_at = ?, updated_at = ? WHERE id = ?", now, now, id);
      if (b.status === 'accepted') {
        const on = b.accepted_on ?? t;
        if (on > t) throw badRequest('The acceptance date cannot be in the future.', { accepted_on: 'Cannot be in the future.' });
        run(app.db, "UPDATE proposals SET status = 'accepted', accepted_on = ?, accepted_version = current_version, accepted_at = ?, declined_at = NULL, updated_at = ? WHERE id = ?", on, now, now, id);
      }
      if (b.status === 'declined') run(app.db, "UPDATE proposals SET status = 'declined', declined_at = ?, updated_at = ? WHERE id = ?", now, now, id);
      if (b.status === 'draft') run(app.db, "UPDATE proposals SET status = 'draft', accepted_on = NULL, accepted_version = NULL, accepted_at = NULL, declined_at = NULL, updated_at = ? WHERE id = ?", now, id);
      logActivity(app, { clientId: p.client_id, kind: 'proposal', summary: `Proposal ${p.number} marked ${PROPOSAL_STATUS_LABEL[b.status].toLowerCase()} (version ${p.current_version})`, refType: 'proposal', refId: id });
      audit(app.db, now, { actor: me, action: 'proposal_status', targetType: 'proposal', targetId: id, details: { from: p.status, to: b.status, version: p.current_version } });
    });
    return { proposal: getProposal(app, id) };
  });

  r.delete('/api/proposals/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const p = getProposal(app, id);
      const sent = one<{ n: number }>(app.db, 'SELECT COUNT(*) AS n FROM proposal_versions WHERE proposal_id = ? AND sent_at IS NOT NULL', id)?.n ?? 0;
      if (p.status !== 'draft' || sent) throw conflict('Only a draft that was never sent can be deleted. Mark it declined instead.');
      run(app.db, 'DELETE FROM proposals WHERE id = ?', id);
      logActivity(app, { clientId: p.client_id, kind: 'proposal', summary: `Draft proposal ${p.number} deleted (number not reused)` });
      audit(app.db, isoNow(app), { actor: me, action: 'proposal_delete', targetType: 'proposal', targetId: id, details: { number: p.number } });
    });
    return { ok: true };
  });

  r.get('/api/proposals/:id/print', async (ctx) => {
    const app = ctx.app;
    const p = getProposal(app, paramId(ctx.params.id));
    const want = Number(ctx.query.get('version') ?? p.current_version);
    const ver = getVersion(app, p.id, Number.isInteger(want) && want > 0 ? want : p.current_version);
    const content = versionContent(ver);
    const client = getClient(app, p.client_id);
    const link = acceptLink(app, p.number, ver.version, content.price.total);
    return {
      proposal: { id: p.id, number: p.number, status: p.status, accepted_on: p.accepted_on, accepted_version: p.accepted_version },
      version: ver.version,
      content,
      seller: sellerSnapshot(app),
      client: billToSnapshot(client),
      acceptLink: link,
      acceptQr: link ? await qrDataUrl(link.url, 180) : null
    };
  });

  registerAgreementRoutes(r);
}
