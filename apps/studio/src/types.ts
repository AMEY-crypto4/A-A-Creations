// Shapes of the API responses the UI reads. The server is the source of truth (apps/studio/server/routes).
import type {
  InvoiceKind,
  InvoiceStatus,
  LeadSource,
  LeadStatus,
  PaymentMethod,
  PipelineStage,
  ProjectStatus,
  ProjectType,
  QuoteStatus,
  Role
} from '../shared/constants.ts';
import type { ContactChannel, ContactOutcome, LeadPriority } from '../shared/cadence.ts';

export type TaxMode = 'none' | 'cgst_sgst' | 'igst';

export interface AuthStatus {
  setupRequired: boolean;
  authenticated: boolean;
  user: { username: string; role: Role } | null;
  idleTimeoutMinutes: number;
  absoluteTimeoutHours: number;
  recoveryCodesRemaining: number | null;
}

export interface ChecklistTemplate {
  id: string;
  title: string;
  suggestedFor: ProjectType[];
  items: string[];
}

export interface Activity {
  id: number;
  at: string;
  kind: string;
  summary: string;
  subject?: string | null;
  lead_id?: number | null;
  client_id?: number | null;
  project_id?: number | null;
  channel?: ContactChannel | null;
  outcome?: ContactOutcome | null;
}

/** Contact tracking shared by leads and clients (migration 005). */
export interface ContactFields {
  follow_up_date: string | null;
  first_contacted_on: string | null;
  last_contacted_at: string | null;
  contact_count: number;
  whatsapp_opt_in_at: string | null;
  do_not_contact: number;
}

export interface Lead extends ContactFields {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  website: string;
  instagram: string;
  source: LeadSource;
  status: LeadStatus;
  notes: string;
  consent_service: number | null;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  notice_version: string;
  submitted_at: string;
  source_page: string;
  form_name: string;
  client_id: number | null;
  priority: LeadPriority;
  tags: string;
  source_ref: string;
  website_score: number | null;
  lost_reason: string;
  created_at: string;
  updated_at: string;
}

export interface Client extends ContactFields {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  industry: string;
  gstin: string;
  website: string;
  instagram: string;
  notes: string;
  stage: PipelineStage;
  stage_changed_at: string;
  consent_marketing: number | null;
  marketing_withdrawn_at: string | null;
  created_at: string;
  updated_at: string;
  unpaid?: number;
  open_projects?: number;
}

export interface Totals {
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
}

export interface Line {
  description: string;
  sac: string;
  qty: number;
  unit_paise: number;
  source_id: string;
  est_hours: number;
}

export interface Quote extends Totals {
  id: number;
  number: string;
  client_id: number;
  status: QuoteStatus;
  title: string;
  issue_date: string;
  valid_until: string;
  discount_percent: number;
  tax_mode: TaxMode;
  tax_rate: number;
  notes: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invoice extends Totals {
  id: number;
  number: string | null;
  kind: InvoiceKind;
  client_id: number;
  quote_id: number | null;
  status: InvoiceStatus;
  issue_date: string | null;
  due_date: string | null;
  discount_percent: number;
  tax_mode: TaxMode;
  tax_rate: number;
  amount_paid: number;
  notes: string;
  void_reason: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: number;
  paid_on: string;
  amount_paise: number;
  method: PaymentMethod;
  reference: string;
  created_at: string;
}

export interface DocClient {
  id: number;
  business_name: string;
  contact_name: string;
  phone: string;
  state?: string;
  stage: PipelineStage;
}

export interface Project {
  id: number;
  client_id: number;
  quote_id: number | null;
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  client_name?: string;
  tasks_total?: number;
  tasks_done?: number;
}

export interface Task {
  id: number;
  section: string;
  title: string;
  done: number;
  done_at: string | null;
  position: number;
}

export interface Milestone {
  id: number;
  title: string;
  due_date: string | null;
  done: number;
  position: number;
}

export interface Seller {
  brandName: string;
  tagline: string;
  tradeName: string;
  legalName: string;
  udyamNumber: string;
  gstRegistered: boolean;
  gstin: string;
  address: string;
  city: string;
  region: string;
  email: string;
  phone: string;
  website: string;
}

export interface PrintData {
  doc: {
    type: 'quote' | 'invoice';
    kind?: InvoiceKind;
    title: string;
    number: string | null;
    status: string;
    issueDate: string | null;
    validUntil: string | null;
    dueDate: string | null;
    taxMode: TaxMode;
    taxRate: number;
    discountPercent: number;
    totals: Totals;
    amountPaid: number;
    balanceDue: number;
    notes: string;
    subject: string;
    quoteNumber: string | null;
    voidReason?: string | null;
  };
  lines: Array<{ description: string; sac: string; qty: number; unit_paise: number }>;
  seller: Seller;
  billTo: { business_name: string; contact_name: string; phone: string; email: string; city: string; state: string; gstin: string };
  payment: null | { upiId: string; upiQr: string; bankAccountName: string; bankName: string; bankAccountNumber: string; bankIfsc: string };
  terms: string[];
  amountInWords: string;
}
