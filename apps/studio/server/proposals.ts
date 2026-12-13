// Proposals: defaults from the client, the optional quote and content/pricing.json; the price snapshot
// (integer paise: totals, 50% deposit, balance) copied into each saved version; numbering (AA-P-0001,
// AA-SA-0001, separate counters); the WhatsApp accept link. The agreement text is in agreement-text.ts.
import { depositPaise, formatDocNumber, isPlaceholder, pricing } from '@aa/core';
import { all, one } from './db.ts';
import type { AppContext } from './router.ts';
import { notFound } from './errors.ts';
import { addDays, today } from './util.ts';
import { amountInWords, formatPaise, loadLines, taxModeFor, totalsFor } from './billing.ts';
import { loadBusiness } from './business-file.ts';
import type { ClientRow } from './routes/clients.ts';
import type { QuoteRow } from './routes/quotes.ts';
import type { CarePlan, Milestone, ProposalContent, ProposalInput, ProposalPrice, ProposalStatus } from '../shared/proposals.ts';

export interface ProposalRow {
  id: number;
  number: string;
  client_id: number;
  quote_id: number | null;
  status: ProposalStatus;
  current_version: number;
  sent_at: string | null;
  accepted_on: string | null;
  accepted_version: number | null;
  accepted_at: string | null;
  declined_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VersionRow {
  id: number;
  proposal_id: number;
  version: number;
  content: string;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export function getProposal(app: AppContext, id: number): ProposalRow {
  const p = one<ProposalRow>(app.db, 'SELECT * FROM proposals WHERE id = ?', id);
  if (!p) throw notFound('Proposal not found.');
  return p;
}

export function getVersion(app: AppContext, proposalId: number, version: number): VersionRow {
  const v = one<VersionRow>(app.db, 'SELECT * FROM proposal_versions WHERE proposal_id = ? AND version = ?', proposalId, version);
  if (!v) throw notFound('Proposal version not found.');
  return v;
}

export function versionContent(v: VersionRow): ProposalContent {
  return JSON.parse(v.content) as ProposalContent;
}

export function listVersions(app: AppContext, proposalId: number): Array<{ version: number; sent_at: string | null; created_at: string; updated_at: string; total: number }> {
  return all<VersionRow>(app.db, 'SELECT * FROM proposal_versions WHERE proposal_id = ? ORDER BY version', proposalId).map((v) => ({
    version: v.version,
    sent_at: v.sent_at,
    created_at: v.created_at,
    updated_at: v.updated_at,
    total: versionContent(v).price.total
  }));
}

/** Next AA-P / AA-SA number. Call inside the transaction that inserts the row. */
export function nextSeriesNumber(app: AppContext, kind: 'proposal' | 'agreement'): string {
  if (!app.db.isTransaction) throw new Error('nextSeriesNumber must run inside a transaction');
  const row = one<{ value: number }>(app.db, 'UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value', kind);
  if (!row) throw new Error(`Counter ${kind} missing`);
  return formatDocNumber(kind === 'proposal' ? 'AA-P' : 'AA-SA', row.value);
}

/** Price snapshot from a quote: its lines and totals, then the deposit (on the pre-tax amount, as the deposit invoice does) plus GST on it. */
export function priceFromQuote(app: AppContext, q: QuoteRow): ProposalPrice {
  const lines = loadLines(app, 'quote_lines', q.id).map((l) => ({ description: l.description, qty: l.qty, unit_paise: l.unit_paise, amount_paise: Math.round(l.qty * l.unit_paise) }));
  return finishPrice('quote', q.id, q.number, lines, q.discount_percent, q.tax_mode, q.tax_rate);
}

/** One fee typed in (no quote). Tax mode follows the client's state, as quotes do. */
export function manualPrice(app: AppContext, client: ClientRow, title: string, feePaise: number): ProposalPrice {
  const lines = feePaise > 0 ? [{ description: title || 'Website project', qty: 1, unit_paise: feePaise, amount_paise: feePaise }] : [];
  return finishPrice('manual', null, '', lines, 0, taxModeFor(app, client.state), 18);
}

function finishPrice(source: 'quote' | 'manual', quoteId: number | null, quoteNumber: string, lines: ProposalPrice['lines'], discountPercent: number, taxMode: ProposalPrice['tax_mode'], taxRate: number): ProposalPrice {
  const t = totalsFor(lines.map((l) => ({ description: l.description, sac: '', qty: l.qty, unit_paise: l.unit_paise, source_id: '', est_hours: 0 })), discountPercent, taxMode, taxRate);
  const pct = pricing.terms.depositPercent;
  const dep = depositPaise(t.taxable, pct);
  const depTotal = totalsFor([{ description: 'Deposit', sac: '', qty: 1, unit_paise: dep, source_id: '', est_hours: 0 }], 0, taxMode, taxRate).total;
  return {
    source, quote_id: quoteId, quote_number: quoteNumber, lines, discount_percent: discountPercent, tax_mode: taxMode, tax_rate: taxRate,
    subtotal: t.subtotal, discount: t.discount, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, tax: t.tax, total: t.total,
    deposit_percent: pct, deposit_paise: Math.min(depTotal, t.total), balance_paise: Math.max(t.total - depTotal, 0), amount_in_words: amountInWords(t.total)
  };
}

export function carePlans(ids: string[]): CarePlan[] {
  return pricing.addons.filter((a) => a.group === 'monthly' && ids.includes(a.id)).map((a) => ({ id: a.id, name: a.name, price: a.price, description: a.description }));
}

export const CARE_PLAN_IDS = pricing.addons.filter((a) => a.group === 'monthly').map((a) => a.id);

/** The package a quote was built from (its first line's source id), for delivery time and revision rounds. */
export function quotePackage(app: AppContext, quoteId: number | null) {
  if (!quoteId) return null;
  const ids = all<{ source_id: string }>(app.db, 'SELECT source_id FROM quote_lines WHERE quote_id = ? ORDER BY position', quoteId).map((x) => x.source_id);
  return pricing.packages.find((p) => ids.includes(p.id)) ?? null;
}

/** True statements only: each is A&A's published practice (site copy, terms and the DPA). */
export const WHY_DEFAULT = [
  'You deal directly with the person who designs and builds your site, from the first call to launch.',
  'Fixed price, agreed in writing before work starts.',
  'Mobile-first: designed for the phone screen first, then scaled up.',
  'No lock-in: once paid in full, the code is yours to host anywhere.',
  'Domain, hosting and Google accounts are set up in your name, with your email as the owner.',
  'Privacy notice, consent checkboxes and security headers are built in, designed to help you meet the DPDP Act.'
];

export function defaultInput(app: AppContext, client: ClientRow, quote: QuoteRow | null): ProposalInput {
  const pkg = quotePackage(app, quote?.id ?? null);
  const scope = quote ? loadLines(app, 'quote_lines', quote.id).map((l) => l.description) : [];
  const timeline: Milestone[] = [
    { title: 'Deposit received and kick-off call', when: 'Day 1' },
    { title: 'Content, photos and logins for your accounts shared', when: 'Within 3 days of kick-off' },
    { title: 'First full draft for your review', when: pkg ? `About halfway through (${pkg.deliveryText} in total)` : 'Agreed at kick-off' },
    { title: `Revisions (${pkg ? pkg.revisionRounds : 2} round${pkg?.revisionRounds === 1 ? '' : 's'})`, when: 'Within 2 working days of each round of feedback' },
    { title: 'Balance paid, then launch on your domain', when: pkg ? `${pkg.deliveryText} from kick-off` : 'Agreed at kick-off' }
  ];
  return {
    title: quote?.title || `Website for ${client.business_name}`,
    problem: '',
    scope,
    timeline,
    delivery: pkg?.deliveryText ?? '',
    not_included: [...pricing.terms.notIncluded],
    care_plan_ids: [...CARE_PLAN_IDS],
    why: [...WHY_DEFAULT],
    next_steps: [
      'Reply on WhatsApp with "I accept", your name and today\'s date (the link below fills this in).',
      `Pay the ${pricing.terms.depositPercent}% deposit against our deposit invoice.`,
      'Share your logo, photos and business details, and invite us to your accounts.',
      'Kick-off call; work starts once the deposit is received.'
    ],
    manual_fee_paise: null
  };
}

/** The content saved for a version: the owner's text plus the price, care plans and dates filled in. */
export function buildContent(app: AppContext, client: ClientRow, quote: QuoteRow | null, input: ProposalInput, issueDate = today(app)): ProposalContent {
  const price = quote ? priceFromQuote(app, quote) : manualPrice(app, client, input.title, input.manual_fee_paise ?? 0);
  return {
    title: input.title,
    problem: input.problem,
    scope: input.scope,
    timeline: input.timeline,
    delivery: input.delivery,
    price,
    not_included: input.not_included,
    care_plans: carePlans(input.care_plan_ids),
    why: input.why,
    next_steps: input.next_steps,
    issue_date: issueDate,
    valid_until: addDays(issueDate, pricing.terms.quoteValidDays)
  };
}

/** Back from content to the editable input (for the editor). */
export function inputFromContent(c: ProposalContent): ProposalInput {
  return {
    title: c.title, problem: c.problem, scope: c.scope, timeline: c.timeline, delivery: c.delivery, not_included: c.not_included,
    care_plan_ids: c.care_plans.map((x) => x.id), why: c.why, next_steps: c.next_steps,
    manual_fee_paise: c.price.source === 'manual' ? (c.price.lines[0]?.unit_paise ?? 0) : null
  };
}

const real = (s: string | undefined) => (s && !isPlaceholder(s) ? s : '');

/** wa.me link to A&A's WhatsApp with the acceptance text filled in (name and date left for the client). */
export function acceptLink(app: AppContext, number: string, version: number, totalPaise: number): { url: string; text: string } | null {
  const b = loadBusiness(app.config.businessJsonPath);
  const wa = real(b.contact.whatsapp).replace(/\D+/g, '');
  const text = `I accept proposal ${number} (version ${version}) for ${formatPaise(totalPaise)}. I agree to the terms. Name: ____ Date: ____`;
  if (wa.length < 10) return null;
  return { url: `https://wa.me/${wa}?text=${encodeURIComponent(text)}`, text };
}
