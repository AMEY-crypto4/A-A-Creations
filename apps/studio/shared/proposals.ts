// Proposals & agreements: statuses, labels and the content shapes shared by the Studio server (validation,
// snapshots) and the UI (editor, print views). Money is integer paise everywhere.

export const PROPOSAL_STATUSES = ['draft', 'sent', 'accepted', 'declined'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined' };

export const AGREEMENT_STATUSES = ['draft', 'sent', 'accepted'] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];
export const AGREEMENT_STATUS_LABEL: Record<AgreementStatus, string> = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted' };

/** How the client's acceptance reached A&A (typed name + date + "I agree", IT Act 2000 electronic record). */
export const ACCEPT_METHODS = ['whatsapp', 'email', 'paper', 'in_person'] as const;
export type AcceptMethod = (typeof ACCEPT_METHODS)[number];
export const ACCEPT_METHOD_LABEL: Record<AcceptMethod, string> = {
  whatsapp: 'WhatsApp reply with name, date and "I agree"',
  email: 'Email reply with name, date and "I agree"',
  paper: 'Signed printed copy',
  in_person: 'Typed and ticked on our laptop, in person'
};

export interface Milestone {
  title: string;
  when: string;
}

export interface PriceLine {
  description: string;
  qty: number;
  unit_paise: number;
  amount_paise: number;
}

export interface ProposalPrice {
  /** 'quote': copied from the linked quote when the version was saved. 'manual': one fee typed in. */
  source: 'quote' | 'manual';
  quote_id: number | null;
  quote_number: string;
  lines: PriceLine[];
  discount_percent: number;
  tax_mode: 'none' | 'cgst_sgst' | 'igst';
  tax_rate: number;
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
  deposit_percent: number;
  /** Deposit including any GST on it: what the deposit invoice will ask for. */
  deposit_paise: number;
  balance_paise: number;
  amount_in_words: string;
}

export interface CarePlan {
  id: string;
  name: string;
  /** Rupees per month (from content/pricing.json when the version was saved). */
  price: number;
  description: string;
}

export interface ProposalContent {
  title: string;
  /** The client's problem, in their own words. */
  problem: string;
  scope: string[];
  timeline: Milestone[];
  delivery: string;
  price: ProposalPrice;
  not_included: string[];
  care_plans: CarePlan[];
  why: string[];
  next_steps: string[];
  issue_date: string;
  valid_until: string;
}

/** What the owner edits; the server fills the price, care-plan details and dates. */
export interface ProposalInput {
  title: string;
  problem: string;
  scope: string[];
  timeline: Milestone[];
  delivery: string;
  not_included: string[];
  care_plan_ids: string[];
  why: string[];
  next_steps: string[];
  /** Used only when the proposal has no quote. */
  manual_fee_paise: number | null;
}

export interface AgreementTerms {
  /** Late fee in % per month on overdue amounts; 0 means no late fee. */
  late_fee_percent: number;
  revision_rounds: number;
  warranty_days: number;
  feedback_days: number;
  cancellation_days: number;
  delivery: string;
  signatory_name: string;
  signatory_role: string;
  /** A&A may show the finished site in its portfolio. */
  portfolio: boolean;
}

export interface AgreementClause {
  n: number;
  heading: string;
  body: string[];
}

export interface AgreementParty {
  name: string;
  detail: string[];
}

/** The full agreement text. Stored as the immutable snapshot once accepted. */
export interface AgreementDoc {
  number: string;
  title: string;
  dated: string;
  provider: AgreementParty;
  client: AgreementParty;
  references: string[];
  clauses: AgreementClause[];
  notice: string;
}
