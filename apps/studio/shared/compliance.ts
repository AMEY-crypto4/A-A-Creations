// Compliance centre: lists, labels and the breach clock maths shared by the Studio server (validation,
// templates) and the UI (labels, live countdowns). Deadlines come from docs/INCIDENT-RESPONSE.md §2 and
// docs/research/DPDP-RULES.md §B5, §B8. Engineering aid, not legal advice.

/** Most DPDP Act 2023 / DPDP Rules 2025 duties (Board reports, Rule 7 notices to people) start on this date. */
export const DPDP_IN_FORCE_DATE = '2027-05-13';
export const DPDP_IN_FORCE_LABEL = 'from 13 May 2027';
/** 13 May 2027, 00:00 IST. */
export const DPDP_IN_FORCE_MS = Date.parse('2027-05-13T00:00:00+05:30');
export const HOUR_MS = 3_600_000;

// ------------------------------------------------------------------------------------------- rights requests

export const DSR_TYPES = ['access', 'correction', 'erasure', 'withdraw-consent', 'nominate', 'grievance'] as const;
export type DsrType = (typeof DSR_TYPES)[number];
export const DSR_TYPE_LABEL: Record<DsrType, string> = {
  access: 'Access to data',
  correction: 'Correction',
  erasure: 'Erasure',
  'withdraw-consent': 'Withdraw consent',
  nominate: 'Nominate someone',
  grievance: 'Grievance'
};

export const DSR_CHANNELS = ['web', 'email', 'whatsapp', 'phone', 'in_person', 'post', 'other'] as const;
export type DsrChannel = (typeof DSR_CHANNELS)[number];
export const DSR_CHANNEL_LABEL: Record<DsrChannel, string> = {
  web: 'Website form',
  email: 'Email',
  whatsapp: 'WhatsApp',
  phone: 'Phone call',
  in_person: 'In person',
  post: 'Post',
  other: 'Other'
};

export const DSR_STATUSES = ['open', 'in_progress', 'done', 'rejected'] as const;
export type DsrStatus = (typeof DSR_STATUSES)[number];
export const DSR_STATUS_LABEL: Record<DsrStatus, string> = { open: 'Open', in_progress: 'In progress', done: 'Done', rejected: 'Refused' };

/** How identity was checked. Never ID documents (DATA-MAP DSR-08). */
export const VERIFY_METHODS = ['reply_from_contact', 'code_to_contact', 'known_client'] as const;
export type VerifyMethod = (typeof VERIFY_METHODS)[number];
export const VERIFY_METHOD_LABEL: Record<VerifyMethod, string> = {
  reply_from_contact: 'Replied from the email or phone we already hold',
  code_to_contact: 'Confirmed a code sent to the contact we hold',
  known_client: 'Known client, recognised on a call or in person'
};

// ------------------------------------------------------------------------------------------- consent register

export const CONSENT_PURPOSES = ['service_enquiry', 'marketing', 'whatsapp'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
export const CONSENT_PURPOSE_LABEL: Record<ConsentPurpose, string> = {
  service_enquiry: 'Reply to enquiry',
  marketing: 'Marketing (tips and offers)',
  whatsapp: 'WhatsApp messages (opt-in)'
};
export const CONSENT_STATUSES = ['given', 'withdrawn', 'not_given'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];
export const CONSENT_STATUS_LABEL: Record<ConsentStatus, string> = { given: 'Given', withdrawn: 'Withdrawn', not_given: 'Not given' };

export const WITHDRAW_CHANNELS = ['whatsapp', 'email', 'phone', 'in_person', 'website', 'other'] as const;
export type WithdrawChannel = (typeof WITHDRAW_CHANNELS)[number];
export const WITHDRAW_CHANNEL_LABEL: Record<WithdrawChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  phone: 'Phone call',
  in_person: 'In person',
  website: 'Website form',
  other: 'Other'
};
export const WITHDRAW_SCOPES = ['marketing', 'all'] as const;
export type WithdrawScope = (typeof WITHDRAW_SCOPES)[number];
export const WITHDRAW_SCOPE_LABEL: Record<WithdrawScope, string> = {
  marketing: 'Stop marketing only',
  all: 'Stop all contact (marketing withdrawn and do not contact)'
};

// ------------------------------------------------------------------------------------------- breach log

export const BREACH_DATA = ['names', 'phones', 'emails', 'business', 'messages', 'billing', 'credentials', 'files', 'visitors'] as const;
export type BreachData = (typeof BREACH_DATA)[number];
export const BREACH_DATA_LABEL: Record<BreachData, string> = {
  names: 'Names',
  phones: 'Phone numbers',
  emails: 'Email addresses',
  business: 'Business details',
  messages: 'Messages and notes',
  billing: 'Quotes, invoices and payment records',
  credentials: 'Passwords, keys or login details',
  files: 'Photos and files',
  visitors: "A client site's visitor or customer data"
};

/** System ids from docs/DATA-MAP.md §2. */
export const BREACH_SYSTEMS = ['LP', 'GM', 'WA', 'PH', 'N1', 'N3', 'GH', 'CL', 'other'] as const;
export type BreachSystem = (typeof BREACH_SYSTEMS)[number];
export const BREACH_SYSTEM_LABEL: Record<BreachSystem, string> = {
  LP: 'Studio laptop (LP)',
  GM: 'Gmail (GM)',
  WA: 'WhatsApp (WA)',
  PH: 'Phone: calls, SMS, contacts (PH)',
  N1: 'Netlify site and functions (N1, N2)',
  N3: 'Netlify Forms (N3)',
  GH: 'GitHub (GH)',
  CL: "Client's own accounts (CL)",
  other: 'Other'
};

export const BREACH_ROLES = ['fiduciary', 'processor'] as const;
export type BreachRole = (typeof BREACH_ROLES)[number];
export const BREACH_ROLE_LABEL: Record<BreachRole, string> = {
  fiduciary: 'A&A decides how the data is used (Data Fiduciary)',
  processor: "A&A handles it for a client (processor: the client's site or data)"
};

export const NOTICE_KINDS = ['cert_in', 'board_initial', 'board_detailed', 'principals', 'client'] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
/** Breach table column holding the time each notice was sent. */
export const NOTICE_COLUMN: Record<NoticeKind, 'cert_in_sent_at' | 'board_initial_sent_at' | 'board_detailed_sent_at' | 'principals_notified_at' | 'client_notified_at'> = {
  cert_in: 'cert_in_sent_at',
  board_initial: 'board_initial_sent_at',
  board_detailed: 'board_detailed_sent_at',
  principals: 'principals_notified_at',
  client: 'client_notified_at'
};

export interface BreachClockInput {
  aware_at: string;
  role: BreachRole;
  cert_in_applies: number | boolean;
  cert_in_sent_at: string | null;
  board_initial_sent_at: string | null;
  board_detailed_sent_at: string | null;
  principals_notified_at: string | null;
  client_notified_at: string | null;
}

export interface BreachClock {
  kind: NoticeKind;
  label: string;
  /** "6 hours", "Without delay", "72 hours", "24 hours". */
  deadline: string;
  /** ISO due time, or null for "without delay". */
  dueAt: string | null;
  sentAt: string | null;
  /** False when this notice is not needed for this incident (client notice when A&A is not the processor). */
  applies: boolean;
  /** False when the duty only starts later (DPDP duties for incidents before 13 May 2027). */
  inForce: boolean;
  /** "In force today", "From 13 May 2027" or "Contract (A&A's DPA)". */
  basis: string;
}

/** The notice clocks for one incident, all started at aware_at (docs/INCIDENT-RESPONSE.md §2). */
export function breachClocks(b: BreachClockInput): BreachClock[] {
  const aware = Date.parse(b.aware_at);
  const due = (hours: number) => new Date(aware + hours * HOUR_MS).toISOString();
  const dpdp = aware >= DPDP_IN_FORCE_MS;
  const dpdpBasis = `DPDP Rules 2025, ${DPDP_IN_FORCE_LABEL}`;
  return [
    { kind: 'cert_in', label: 'CERT-In report', deadline: '6 hours', dueAt: due(6), sentAt: b.cert_in_sent_at, applies: !!b.cert_in_applies, inForce: true, basis: 'CERT-In Directions 2022, in force today' },
    { kind: 'board_initial', label: 'Data Protection Board: first report', deadline: 'Without delay', dueAt: null, sentAt: b.board_initial_sent_at, applies: b.role === 'fiduciary', inForce: dpdp, basis: `Rule 7(2)(a), ${DPDP_IN_FORCE_LABEL}` },
    { kind: 'board_detailed', label: 'Data Protection Board: detailed report', deadline: '72 hours', dueAt: due(72), sentAt: b.board_detailed_sent_at, applies: b.role === 'fiduciary', inForce: dpdp, basis: `Rule 7(2)(b), ${DPDP_IN_FORCE_LABEL}` },
    { kind: 'principals', label: 'Affected people told', deadline: 'Without delay', dueAt: null, sentAt: b.principals_notified_at, applies: b.role === 'fiduciary', inForce: dpdp, basis: dpdpBasis.replace('DPDP Rules 2025', 'Rule 7(1)') },
    { kind: 'client', label: 'Client told (A&A as processor)', deadline: '24 hours', dueAt: due(24), sentAt: b.client_notified_at, applies: b.role === 'processor', inForce: true, basis: "Contract: A&A's DPA" }
  ];
}

export type ClockState = 'sent' | 'overdue' | 'running' | 'asap' | 'not_needed' | 'not_in_force';

export function clockState(c: BreachClock, nowMs: number): { state: ClockState; msLeft: number | null } {
  if (c.sentAt) return { state: 'sent', msLeft: null };
  if (!c.applies) return { state: 'not_needed', msLeft: null };
  if (!c.inForce) return { state: 'not_in_force', msLeft: c.dueAt ? Date.parse(c.dueAt) - nowMs : null };
  if (!c.dueAt) return { state: 'asap', msLeft: null };
  const msLeft = Date.parse(c.dueAt) - nowMs;
  return { state: msLeft < 0 ? 'overdue' : 'running', msLeft };
}

/** 5 h 03 min 09 s; 2 d 4 h 10 min; uses the absolute value (callers add "left" or "overdue"). */
export function formatDuration(ms: number): string {
  const total = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  if (d) return `${d} d ${h} h ${p(m)} min`;
  if (h) return `${h} h ${p(m)} min ${p(s)} s`;
  return `${m} min ${p(s)} s`;
}

// ------------------------------------------------------------------------------------------- reviews (ISMS §8)

export const REVIEW_ITEMS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'mfa', label: 'MFA still on for every account; no unknown sessions or connected apps' },
  { id: 'restore', label: 'Studio backup restored successfully on a test copy' },
  { id: 'deps', label: 'Dependabot PRs merged; npm audit reviewed' },
  { id: 'updates', label: 'Windows, Chrome and Node updated' },
  { id: 'retention', label: 'Leads past retention purged (Compliance, Retention)' },
  { id: 'requests', label: 'Rights requests and grievances all closed within 30 days' },
  { id: 'risks', label: 'Risk register reviewed; new risks added' },
  { id: 'incidents', label: 'Incidents and near-misses reviewed; lessons applied' },
  { id: 'suppliers', label: 'Supplier list current; unused accounts closed' },
  { id: 'objectives', label: 'Objectives in ISMS §3 measured and recorded' }
];
export const REVIEW_EVERY_MONTHS = 3;

// ------------------------------------------------------------------------------------------- documents

export const DOC_KINDS = ['dpa', 'handover', 'prelaunch', 'isms-review'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const DOC_KIND_LABEL: Record<DocKind, string> = {
  dpa: 'Data Processing Agreement (client)',
  handover: 'Client handover pack',
  prelaunch: 'Pre-launch DPDP checklist',
  'isms-review': 'ISMS quarterly review sheet'
};
export const DOC_NEEDS_CLIENT: Record<DocKind, boolean> = { dpa: true, handover: true, prelaunch: true, 'isms-review': false };
export const LEGAL_NOTICE = 'Template, not legal advice; have a lawyer review before relying on it.';

// ------------------------------------------------------------------------------------------- retention

export const RETENTION_RULE_IDS = ['cold_leads', 'enquiries', 'quotes', 'proposals', 'clients', 'dsr_scrub', 'dsr_delete', 'consent_records', 'breaches'] as const;
export type RetentionRuleId = (typeof RETENTION_RULE_IDS)[number];
