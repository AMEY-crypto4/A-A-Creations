// Enums and labels shared by the Studio server (validation) and the React UI (labels, selects).
// Values are stored in the database as the snake_case ids; labels are for display only.

export const ROLES = ['owner', 'collaborator', 'read_only'] as const;
export type Role = (typeof ROLES)[number];

export const LEAD_STATUSES = ['new', 'contacted', 'audit_sent', 'follow_up', 'won', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  audit_sent: 'Audit sent',
  follow_up: 'Follow-up',
  won: 'Won',
  lost: 'Lost'
};

// 'osm' (OpenStreetMap, from Find leads) needs migration 007, which widened the leads.source CHECK.
export const LEAD_SOURCES = ['walk_in', 'referral', 'instagram', 'google_maps', 'osm', 'website_form', 'cold_call', 'whatsapp', 'other'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];
export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  walk_in: 'Walk-in',
  referral: 'Referral',
  instagram: 'Instagram',
  google_maps: 'Google Maps',
  osm: 'OpenStreetMap',
  website_form: 'Website form',
  cold_call: 'Cold call',
  whatsapp: 'WhatsApp',
  other: 'Other'
};

export const PIPELINE_STAGES = ['lead', 'audit_sent', 'quoted', 'deposit_paid', 'in_progress', 'review', 'delivered', 'fully_paid', 'lost'] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];
export const STAGE_LABEL: Record<PipelineStage, string> = {
  lead: 'Lead',
  audit_sent: 'Audit sent',
  quoted: 'Quoted',
  deposit_paid: 'Deposit paid',
  in_progress: 'In progress',
  review: 'Review',
  delivered: 'Delivered',
  fully_paid: 'Fully paid',
  lost: 'Lost'
};
/** The stages in order, without Lost (Lost can be reached from any stage). */
export const STAGE_FLOW: PipelineStage[] = ['lead', 'audit_sent', 'quoted', 'deposit_paid', 'in_progress', 'review', 'delivered', 'fully_paid'];

export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired'] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired'
};

export const INVOICE_STATUSES = ['draft', 'issued', 'part_paid', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  part_paid: 'Part-paid',
  paid: 'Paid',
  void: 'Void'
};

export const INVOICE_KINDS = ['standard', 'deposit', 'balance'] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export const INVOICE_KIND_LABEL: Record<InvoiceKind, string> = {
  standard: 'Invoice',
  deposit: 'Deposit invoice',
  balance: 'Balance invoice'
};

export const PAYMENT_METHODS = ['upi', 'bank_transfer', 'cash', 'payment_link', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  payment_link: 'Payment link',
  other: 'Other'
};

export const PROJECT_TYPES = [
  'starter_website',
  'growth_website',
  'custom_website',
  'catalogue_site',
  'onboarding',
  'ads_setup',
  'growth_retainer',
  'care_plan'
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];
export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  starter_website: 'Starter website',
  growth_website: 'Growth website',
  custom_website: 'Custom website',
  catalogue_site: 'Catalogue site',
  onboarding: 'Onboarding service',
  ads_setup: 'Ads setup',
  growth_retainer: 'Growth retainer',
  care_plan: 'Care plan'
};

export const PROJECT_STATUSES = ['planned', 'active', 'on_hold', 'review', 'done', 'cancelled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: 'Planned',
  active: 'Active',
  on_hold: 'On hold',
  review: 'Client review',
  done: 'Done',
  cancelled: 'Cancelled'
};

/** States and union territories with their GST state codes (place of supply). */
export const INDIAN_STATES: ReadonlyArray<{ code: string; name: string }> = [
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '18', name: 'Assam' },
  { code: '10', name: 'Bihar' },
  { code: '04', name: 'Chandigarh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '07', name: 'Delhi' },
  { code: '30', name: 'Goa' },
  { code: '24', name: 'Gujarat' },
  { code: '06', name: 'Haryana' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '20', name: 'Jharkhand' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '38', name: 'Ladakh' },
  { code: '31', name: 'Lakshadweep' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '27', name: 'Maharashtra' },
  { code: '14', name: 'Manipur' },
  { code: '17', name: 'Meghalaya' },
  { code: '15', name: 'Mizoram' },
  { code: '13', name: 'Nagaland' },
  { code: '21', name: 'Odisha' },
  { code: '34', name: 'Puducherry' },
  { code: '03', name: 'Punjab' },
  { code: '08', name: 'Rajasthan' },
  { code: '11', name: 'Sikkim' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '16', name: 'Tripura' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '19', name: 'West Bengal' }
];

// Formats. Kept here so the server validates and the UI hints with the same rule.
/** GSTIN: 2-digit state code, 10-char PAN, entity number, 'Z', check character. */
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
/** Udyam registration number, e.g. UDYAM-MH-00-0000000. */
export const UDYAM_RE = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;
export const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[a-zA-Z]{2,}$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const PASSWORD_MIN = 12;
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000;
export const LOCKOUT_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
export const RECOVERY_CODE_COUNT = 10;
