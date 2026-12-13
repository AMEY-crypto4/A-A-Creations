// Printable compliance documents, filled from content/business.json (seller snapshot) and the chosen client:
// the client Data Processing Agreement (A&A as processor), the client handover pack, the pre-launch DPDP
// checklist and the ISMS quarterly review sheet. Legal text is a template, not legal advice.
import { all } from './db.ts';
import type { AppContext } from './router.ts';
import { loadBusiness } from './business-file.ts';
import { sellerSnapshot } from './billing.ts';
import type { ClientRow } from './routes/clients.ts';
import { localDate } from './util.ts';
import { isPlaceholder, pricing } from '@aa/core';
import { DOC_KIND_LABEL, LEGAL_NOTICE, REVIEW_ITEMS } from '../shared/compliance.ts';
import type { DocKind } from '../shared/compliance.ts';

export interface DocSection {
  heading: string;
  paras?: string[];
  items?: string[];
  checks?: string[];
  table?: { head: string[]; rows: string[][] };
}
export interface DocParty {
  role: string;
  name: string;
  detail: string[];
}
export interface ComplianceDoc {
  kind: DocKind;
  title: string;
  subtitle: string;
  dated: string;
  notice: string;
  parties: DocParty[];
  sections: DocSection[];
  signatures: Array<{ label: string; name: string }>;
}

const real = (s: string | undefined | null) => (s && !isPlaceholder(s) ? s : '');

function parties(app: AppContext, client: ClientRow | null, clientRole: string, aaRole: string): DocParty[] {
  const s = sellerSnapshot(app);
  const aa: DocParty = {
    role: aaRole,
    name: s.legalName || s.tradeName || s.brandName,
    detail: [s.tradeName && s.tradeName !== (s.legalName || s.tradeName) ? `Trading as ${s.tradeName}` : '', s.address || [s.city, s.region].filter(Boolean).join(', '), [s.phone, s.email].filter(Boolean).join(' · '), s.udyamNumber ? `Udyam: ${s.udyamNumber}` : ''].filter(Boolean)
  };
  if (!client) return [aa];
  const c: DocParty = {
    role: clientRole,
    name: client.business_name,
    detail: [client.contact_name, [client.city, client.state].filter(Boolean).join(', '), [client.phone, client.email].filter(Boolean).join(' · '), client.website].filter(Boolean)
  };
  return [c, aa];
}

function dpa(app: AppContext, client: ClientRow): ComplianceDoc {
  const b = loadBusiness(app.config.businessJsonPath);
  const city = real(b.legal.jurisdictionCity) || real(b.location.city) || 'Mumbai';
  const site = client.website ? ` (${client.website})` : '';
  return {
    kind: 'dpa',
    title: 'Data Processing Agreement',
    subtitle: `For ${client.business_name}'s website${site}`,
    dated: localDate(app.now()),
    notice: LEGAL_NOTICE,
    parties: parties(app, client, 'Client (Data Fiduciary)', 'A&A (Data Processor)'),
    sections: [
      { heading: '1. What this agreement covers', paras: [`This Data Processing Agreement ("DPA") forms part of the service agreement between the parties for the client's website${site}. It applies whenever A&A hosts, operates or can access personal data of the client's site visitors or customers on the client's behalf. For that data the client is the Data Fiduciary and A&A is a Data Processor under the Digital Personal Data Protection Act, 2023 (DPDP Act) and the DPDP Rules, 2025.`] },
      { heading: '2. Subject matter, duration, nature and purpose', items: ["Subject matter: the client's website and the forms or tools listed in clause 3.", 'Duration: while A&A provides services (build, support window, Care Plan), plus the return or deletion period in clause 11.', 'Nature: hosting and maintenance, receiving and forwarding form submissions, backups and fixing faults.', 'Purpose: only to provide the agreed services to the client. A&A does not use the data for its own purposes.'] },
      {
        heading: '3. People and personal data',
        table: {
          head: ['People', 'Personal data', 'Where it comes from'],
          rows: [
            ['Visitors who use the contact or enquiry form', 'Name, phone or email, message, consent choices, notice version, time sent', 'Website form'],
            ['Customers who book (only if booking is part of the site)', 'Name, phone, email, service, date and time slot', 'Booking form'],
            ['Customers who pay online (only if payments are part of the site)', 'Order and payment ids, amount, status. Card and UPI details stay with the payment provider.', 'Payment provider'],
            ['People in photos, reviews or testimonials', 'Photos, first name and initial', 'Supplied by the client']
          ]
        }
      },
      { heading: "4. The client's instructions", paras: ['A&A processes the data only on the client\'s documented instructions: this DPA, the service agreement and written messages by email or WhatsApp. If A&A believes an instruction breaks the law, A&A says so and does not act on it until the client confirms in writing.'] },
      { heading: '5. Confidentiality', paras: ["Only A&A's owner, and any freelancer A&A engages under a written confidentiality agreement, may access the data, and only as far as the work needs."] },
      { heading: '6. Security safeguards', items: ['HTTPS on every page; security headers set on the site.', "Accounts in the client's name with multi-factor authentication; A&A works as an invited user with the least access it needs.", 'Logs of access where the provider offers them; backups of the site and its settings.', 'No personal data in code repositories, test data or logs; encrypted laptop with screen lock; unique passwords in a password manager.'] },
      {
        heading: '7. Sub-processors',
        paras: ['The client approves these sub-processors by signing. A&A tells the client before adding or replacing one, and the client may object. Where an account is in the client\'s name, the provider contracts with the client directly.'],
        table: { head: ['Provider', 'What it does', 'Where'], rows: [['Netlify, Inc.', 'Site hosting and form submissions', 'USA / global'], ['Cloudflare, Inc. (Turnstile), if used', 'Spam check on forms', 'Global'], ['Google LLC (Gmail), if form notifications are on', 'Email copy of form submissions', 'Global'], ['Razorpay Software Pvt. Ltd., if online payments are part of the site', 'Payments', 'India']] }
      },
      { heading: '8. Personal data breaches', paras: ['A&A tells the client within 24 hours of becoming aware of a breach affecting this data, with what A&A knows: what happened (nature, extent, timing, location), the likely impact, the data and number of people involved, what A&A has done, and a contact person. A&A then helps the client tell the affected people and, from 13 May 2027, the Data Protection Board. A&A also reports to CERT-In where the CERT-In Directions of 2022 require it.'] },
      { heading: '9. Requests from people', paras: [`If someone asks A&A to exercise their rights over the client's data, A&A passes the request to the client within ${b.grievance.acknowledgeWithinDays || 2} working days and helps the client answer within the client's published timeline.`] },
      { heading: '10. Withdrawal of consent and erasure', paras: ['When the client tells A&A that a person has withdrawn consent or that the purpose has ended, A&A stops processing that person\'s data and erases it from systems A&A controls within 7 days, unless a law requires it to be kept.'] },
      { heading: '11. End of the services', paras: ['Within 30 days after the services end, A&A returns (as an export) or deletes the personal data in systems A&A controls, as the client chooses, and confirms in writing. Backups age out within 30 days.'] },
      { heading: '12. Logs', paras: ['Where Rule 8(3) of the DPDP Rules, 2025 requires it (from 13 May 2027), A&A keeps the processing logs it controls for one year from the processing and then deletes them.'] },
      { heading: '13. Information and audit', paras: ['A&A gives the client the information reasonably needed to show that this DPA is followed, and answers reasonable questions once a year or after an incident.'] },
      { heading: '14. Liability, law and courts', paras: [`Liability is as set out in the service agreement. This DPA is governed by the laws of India; the courts at ${city} have exclusive jurisdiction.`] }
    ],
    signatures: [
      { label: 'For the client (Data Fiduciary)', name: client.contact_name || '' },
      { label: 'For A&A (Data Processor)', name: real(b.owner.fullName) }
    ]
  };
}

function handover(app: AppContext, client: ClientRow): ComplianceDoc {
  const b = loadBusiness(app.config.businessJsonPath);
  const care = pricing.addons.filter((a) => a.group === 'monthly').map((a) => `${a.name}: ₹${a.price.toLocaleString('en-IN')} per month. ${a.description}`);
  return {
    kind: 'handover',
    title: 'Website handover pack',
    subtitle: `${client.business_name}: your accounts, access, backups and data duties`,
    dated: localDate(app.now()),
    notice: LEGAL_NOTICE,
    parties: parties(app, client, 'Client', 'Handed over by'),
    sections: [
      { heading: '1. Your accounts, in your name', paras: ['Every account below is owned by you. A&A was only an invited user. Write the account name and tick when you have checked you are the owner.'], checks: ['Domain registrar: registrant is you; renewal date noted: ________', 'Hosting (Netlify): you are the team owner', 'Google Business Profile: you are the primary owner', 'Google Search Console: you are an owner', 'WhatsApp Business: on your own phone and number', 'Form notifications go to your own email address', 'Analytics (only if used): owned by you'] },
      { heading: '2. Access removed', checks: ['A&A removed from the hosting team and every account above (date: ________)', 'Deploy keys and API keys that A&A created have been rotated', 'Any password ever shared with A&A has been changed by you', 'A&A has deleted its copies of any credentials and exports'] },
      { heading: '3. Backups', checks: ['Full site source handed over (zip or repository) on ________, kept at ________', 'You know how to restore: re-deploy the source to your hosting account', 'Care Plan backups (if you have a Care Plan): where they are kept and for how long'] },
      { heading: '4. Passwords and access: our policy', items: ['A&A never asks for, or keeps, your passwords. Invite us as a user instead.', 'Turn on multi-factor authentication (an authenticator app) for every account.', 'Keep recovery codes offline. Change any password that was sent in a chat.', 'Remove people who no longer need access, at least every three months.'] },
      {
        heading: '5. Personal data your site collects',
        paras: ['You are the Data Fiduciary for your visitors\' data under the DPDP Act, 2023. Suggested retention (decide your own and put it in your privacy notice):'],
        table: { head: ['Data', 'Why', 'Suggested retention'], rows: [['Enquiry form: name, phone or email, message, consent choices', 'To reply to the enquiry', '12 months after the last contact if no sale'], ['Booking details (if used)', 'To provide the appointment', '12 months after the appointment, unless your sector needs longer'], ['Online payment records (if used)', 'Orders and tax', 'Your tax period (ask your CA)']] }
      },
      { heading: '6. Your duties in short', items: ['Keep the privacy notice and grievance contact on your site up to date.', 'Answer data requests (access, correction, erasure, withdrawal) within 30 days.', 'If you find a data breach, tell the affected people and, from 13 May 2027, the Data Protection Board without delay. A&A tells you within 24 hours if A&A finds one in systems it runs for you.', 'Do not add trackers, chat widgets or new forms without checking what data they collect.'] },
      { heading: '7. Ownership and licences', items: ['You own the code and content we made for you once paid in full. A&A keeps its reusable code and templates and gives you a permanent licence to use them in this site.', 'Fonts are self-hosted under their own licences (for example the SIL Open Font License). Photos are yours or licensed.'] },
      { heading: '8. Support after launch', items: [`Support contact: ${real(b.contact.phoneDisplay)}${real(b.contact.email) ? `, ${real(b.contact.email)}` : ''}.`, ...care] }
    ],
    signatures: [
      { label: 'Handed over by (A&A)', name: real(b.owner.fullName) },
      { label: 'Received by (client)', name: client.contact_name || '' }
    ]
  };
}

function prelaunch(app: AppContext, client: ClientRow): ComplianceDoc {
  const clinic = client.industry === 'clinics';
  return {
    kind: 'prelaunch',
    title: 'Pre-launch DPDP checklist',
    subtitle: `${client.business_name}${client.website ? ` · ${client.website}` : ''}`,
    dated: localDate(app.now()),
    notice: LEGAL_NOTICE,
    parties: parties(app, client, 'Client site', 'Checked by'),
    sections: [
      { heading: 'Notice and consent', checks: ['Privacy notice published, with a version and date, and linked from every form', 'Short notice beside each form: what the details are for, how long they are kept, where they are stored, how to withdraw', 'Service consent checkbox unticked by default; marketing consent separate and optional', 'Age declaration ("I am 18 or older") on every form', 'Withdrawing is as easy as giving consent (link, email or WhatsApp "stop")'] },
      { heading: 'Collect only what is needed', checks: ['Forms ask only for name, phone or email, message and the fields agreed with the client', 'No Aadhaar, PAN, bank, card or other ID fields anywhere', ...(clinic ? ['Clinic: no free-text "reason for visit" or health details on forms (health data is sensitive)'] : [])] },
      { heading: 'Rights and grievance', checks: ['Grievance contact and response time (30 days) published', 'A way to send data requests (form, email or WhatsApp) is published'] },
      { heading: 'Security', checks: ['HTTPS everywhere; security headers and content security policy pass', 'No third-party trackers or analytics without a consent decision; no non-essential cookies', 'Spam protection on forms (honeypot, rate limit or Turnstile)', "Hosting, domain and Google accounts in the client's name with multi-factor authentication"] },
      { heading: 'Processors and contracts', checks: ['Data Processing Agreement signed if A&A keeps access after launch', 'Hosting provider and region named in the privacy notice'] },
      { heading: 'Retention, breach and backups', checks: ['Retention period for form submissions decided and written in the notice', 'Breach contacts recorded (client contact; A&A tells the client within 24 hours)', 'Backup of the site source handed over'] },
      { heading: 'Final test', checks: ['Test submission end to end with test data only (example.com email, clearly invalid phone)', 'The notice version is recorded with the submission', 'WhatsApp click-to-chat button says that messages go to WhatsApp (Meta)'] }
    ],
    signatures: [
      { label: 'Checked by (A&A)', name: '' },
      { label: 'Approved by (client)', name: client.contact_name || '' }
    ]
  };
}

function ismsReview(app: AppContext): ComplianceDoc {
  const rows = all<{ done_on: string; items: string }>(app.db, "SELECT done_on, items FROM reviews WHERE kind = 'isms_quarterly' ORDER BY done_on DESC LIMIT 40");
  const last = (id: string) => rows.find((r) => (JSON.parse(r.items) as string[]).includes(id))?.done_on ?? 'never';
  return {
    kind: 'isms-review',
    title: 'ISMS quarterly review',
    subtitle: 'Self-review against docs/security/ISMS.md §8 (aligned with ISO/IEC 27001:2022, not certified)',
    dated: localDate(app.now()),
    notice: 'Engineering record for the owner. Keep the signed sheet with the ISMS documents.',
    parties: [],
    sections: [
      { heading: 'Checklist', table: { head: ['Item', 'Done', 'Last done (Studio)', 'Notes'], rows: REVIEW_ITEMS.map((i) => [i.label, '☐', last(i.id), '']) } },
      {
        heading: 'Objectives (ISMS §3), measured this quarter',
        table: {
          head: ['Objective', 'Measure', 'Target', 'This quarter'],
          rows: [
            ['No account compromise', 'MFA on every account in the asset register', '100%', ''],
            ['Recoverable data', 'Backup age; tested restore', '< 24 h; restore every quarter', ''],
            ['Patched systems', 'Windows, Chrome, Node updates; Dependabot PRs', 'Within 14 days (critical: 3)', ''],
            ['Timely rights requests', 'Requests answered within 30 days', '100%', ''],
            ['Clean deploys', 'Headers and tests pass before every deploy', '100%', '']
          ]
        }
      },
      { heading: 'Risks and incidents', paras: ['New or changed risks (add them to docs/security/RISK-REGISTER.md): ____________________', 'Incidents and near-misses this quarter, and lessons applied: ____________________'] }
    ],
    signatures: [{ label: 'Reviewed by (owner)', name: real(loadBusiness(app.config.businessJsonPath).owner.fullName) }]
  };
}

export function buildDoc(app: AppContext, kind: DocKind, client: ClientRow | null): ComplianceDoc {
  if (kind === 'isms-review') return ismsReview(app);
  if (!client) throw new Error(`${DOC_KIND_LABEL[kind]} needs a client`);
  if (kind === 'dpa') return dpa(app, client);
  if (kind === 'handover') return handover(app, client);
  return prelaunch(app, client);
}
