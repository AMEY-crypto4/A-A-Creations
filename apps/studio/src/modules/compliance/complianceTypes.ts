// Response shapes of the Compliance centre API (server/routes/compliance.ts, compliance-breaches.ts,
// data-requests.ts).
import type {
  BreachClock,
  BreachData,
  BreachRole,
  BreachSystem,
  ConsentPurpose,
  ConsentStatus,
  DocKind,
  DsrChannel,
  DsrStatus,
  DsrType,
  RetentionRuleId
} from '../../../shared/compliance.ts';

export interface Overview {
  now: string;
  today: string;
  requests: Array<{ id: number; request_type: DsrType; label: string; channel: DsrChannel; received_at: string; status: DsrStatus; due_on: string; days_left: number }>;
  breaches: Array<{ id: number; title: string; aware_at: string; role: BreachRole; clocks: BreachClock[] }>;
  retention: { total: number; last_purge_at: string | null; rules: Array<{ id: RetentionRuleId; label: string; count: number }> };
  review: ReviewStatus;
  consent: { given: number; withdrawn: number };
}

export interface ReviewStatus {
  last_done_on: string | null;
  next_due_on: string;
  overdue: boolean;
  items: Array<{ id: string; label: string; last_done: string | null }>;
}

export interface ConsentRow {
  key: string;
  subject_type: 'lead' | 'client' | 'erased';
  subject_id: number | null;
  who: string;
  purpose: ConsentPurpose;
  status: ConsentStatus;
  given_at: string | null;
  notice_version: string;
  source: string;
  withdrawn_at: string | null;
  do_not_contact: boolean;
  evidence: number;
}

export interface DsrListRow {
  id: number;
  request_type: DsrType;
  label: string;
  received_at: string;
  name: string;
  phone: string;
  email: string;
  status: DsrStatus;
  channel: DsrChannel;
  resolved_at: string | null;
  verified_at: string | null;
  scrubbed_at: string | null;
  due_on: string;
  days_left: number;
}

export interface DsrDetail {
  request: DsrListRow & { message: string; resolution: string; verification_method: string; verification_label: string; source_page: string; notice_version: string };
  clock: { due_on: string; days_left: number };
  matches: {
    leads: Array<{ id: number; business_name: string; contact_name: string; phone: string; email: string; status: string; client_id: number | null }>;
    clients: Array<{ id: number; business_name: string; contact_name: string; phone: string; email: string; stage: string; quotes: number; invoices: number; projects: number; proposals: number }>;
  };
  actions: Array<{ id: number; at: string; action: string; summary: string }>;
  today: string;
}

export interface ErasurePreview {
  plan: {
    leads: Array<{ id: number; label: string; timeline: number }>;
    clients: Array<{ id: number; label: string; timeline: number }>;
    restricted: Array<{ id: number; label: string; timeline: number; fields: string[]; reason: string }>;
    kept: Array<{ what: string; count: number; reason: string }>;
  };
  summary: { leads: number; clients: number; restricted: number; timeline: number };
  confirm: { token: string; expiresAt: string } | null;
}

export interface PlanRule {
  id: RetentionRuleId;
  code: string;
  label: string;
  explain: string;
  action: 'delete' | 'scrub';
  months: number;
  min: number;
  max: number;
  cutoff: string;
  count: number;
  ids: number[];
  sample: string[];
}

export interface RetentionPlan {
  rules: PlanRule[];
  kept: Array<{ what: string; count: number; reason: string }>;
  total: number;
}

export interface Breach {
  id: number;
  title: string;
  description: string;
  detected_at: string;
  aware_at: string;
  role: BreachRole;
  client_id: number | null;
  client_name: string | null;
  data_categories: BreachData[];
  systems: BreachSystem[];
  people_affected: number;
  cert_in_applies: number;
  extension_requested_at: string | null;
  cause: string;
  mitigation: string;
  remediation: string;
  lessons: string;
  status: 'open' | 'closed';
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  clocks: BreachClock[];
}

export interface BreachTemplate {
  id: 'A' | 'B' | 'C' | 'D';
  title: string;
  when: string;
  text: string;
}

export interface DocSection {
  heading: string;
  paras?: string[];
  items?: string[];
  checks?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface ComplianceDoc {
  kind: DocKind;
  title: string;
  subtitle: string;
  dated: string;
  notice: string;
  parties: Array<{ role: string; name: string; detail: string[] }>;
  sections: DocSection[];
  signatures: Array<{ label: string; name: string }>;
}
