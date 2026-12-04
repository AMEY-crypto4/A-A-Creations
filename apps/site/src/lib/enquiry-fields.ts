// The exact field names stored in Netlify Forms for every submission (enquiries, audit requests and
// data-rights requests), in CSV column order. Shared by the hidden form definition
// (components/NetlifyFormDefinition.astro), the Netlify Function (netlify/lib/enquiry.ts) and
// docs/COMPLIANCE.md. Studio imports the CSV by these names.
export const NETLIFY_FORM_NAME = 'enquiry';

export const ENQUIRY_FIELDS = [
  'name',
  'phone',
  'email',
  'business',
  'website',
  'message',
  'form',
  'request_type',
  'consent_service',
  'consent_marketing',
  'notice_version',
  'submitted_at',
  'source_page'
] as const;

export type EnquiryField = (typeof ENQUIRY_FIELDS)[number];

/** Honeypot field name, shared by the visible forms and the Netlify form definition. */
export const HONEYPOT_FIELD = 'bot-field';

/** The forms that post to /api/enquiry (stored in the `form` column). */
export const FORM_TYPES = ['audit', 'contact', 'data-request'] as const;
export type FormType = (typeof FORM_TYPES)[number];

/** Data-rights request types (stored in `request_type`; empty for audit and contact). */
export const REQUEST_TYPES = ['access', 'correction', 'erasure', 'withdraw-consent', 'nominate', 'grievance'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

/** Request types where the details box must be filled in (we cannot act without them). */
export const REQUEST_TYPES_NEEDING_DETAILS: readonly RequestType[] = ['correction', 'nominate', 'grievance'];

/** Where each form lands after a successful submission. */
export const SUCCESS_PATHS: Record<FormType, string> = {
  audit: '/thanks/',
  contact: '/thanks/',
  'data-request': '/privacy/request/received/'
};
