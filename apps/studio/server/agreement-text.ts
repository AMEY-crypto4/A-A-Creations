// Service agreement text: the 13 clauses of the legacy agreement (legacy/site-v1/tools/aa-agreement.html)
// adapted to India, plus the clauses Indian practice and the DPDP Act need (client responsibilities, accounts
// in the client's name, data protection, acceptance as an electronic record under the IT Act 2000). Built
// from the proposal version it refers to; frozen into accepted_snapshot when the client accepts.
// Template, not legal advice.
import { isPlaceholder, pricing } from '@aa/core';
import type { AppContext } from './router.ts';
import { formatPaise, longDate, sellerSnapshot } from './billing.ts';
import { loadBusiness } from './business-file.ts';
import type { ClientRow } from './routes/clients.ts';
import { LEGAL_NOTICE } from '../shared/compliance.ts';
import type { AgreementClause, AgreementDoc, AgreementTerms, ProposalContent } from '../shared/proposals.ts';

const real = (s: string | undefined) => (s && !isPlaceholder(s) ? s : '');

export function defaultTerms(client: ClientRow, content: ProposalContent, revisionRounds: number | null): AgreementTerms {
  return {
    late_fee_percent: 0,
    revision_rounds: revisionRounds ?? 2,
    warranty_days: 30,
    feedback_days: 7,
    cancellation_days: 7,
    delivery: content.delivery,
    signatory_name: client.contact_name,
    signatory_role: 'Owner',
    portfolio: true
  };
}

export interface AgreementSource {
  number: string;
  dated: string;
  proposalNumber: string;
  proposalVersion: number;
  content: ProposalContent;
  client: ClientRow;
  terms: AgreementTerms;
}

export function buildAgreementDoc(app: AppContext, s: AgreementSource): AgreementDoc {
  const b = loadBusiness(app.config.businessJsonPath);
  const seller = sellerSnapshot(app);
  const t = s.terms;
  const p = s.content.price;
  const aa = seller.tradeName || seller.brandName;
  const city = real(b.legal.jurisdictionCity) || 'Mumbai';
  const ref = `proposal ${s.proposalNumber} (version ${s.proposalVersion}, dated ${longDate(s.content.issue_date)})`;
  const extraRound = pricing.addons.find((a) => a.id === 'extra-revision');
  const gst = p.tax ? `The fees include GST of ${formatPaise(p.tax)} as shown in the proposal.` : seller.gstRegistered ? 'GST, if it applies, is added as a separate line on each invoice.' : `No GST is charged: ${aa} is not registered for GST. If it registers later, GST is added only to invoices issued after that.`;
  const lateFee = t.late_fee_percent > 0 ? ` Overdue amounts carry a late fee of ${t.late_fee_percent}% per month (simple interest) from the due date until paid.` : '';
  const clauses: Array<Omit<AgreementClause, 'n'>> = [
    { heading: 'Scope of work', body: [`${aa} ("A&A") will design and build the work described in ${ref} (the "Proposal"), which forms part of this agreement. Anything not listed in the Proposal is outside the scope.`, 'Changes to the scope are agreed in writing (email or WhatsApp is enough) and may change the fees and the timeline. A&A quotes extra work before doing it.'] },
    { heading: 'Timeline and delivery', body: [`A&A aims to deliver ${t.delivery ? `within ${t.delivery}` : 'on the timeline in the Proposal'}, counted from the later of the deposit being received and the client supplying the content listed in the Proposal.`, 'Dates move by the length of any delay in the client providing content, feedback, access or payment.'] },
    {
      heading: 'Fees and payment',
      body: [
        `The fees are ${formatPaise(p.total)} (${p.amount_in_words}), as itemised in the Proposal. ${gst}`,
        `A ${p.deposit_percent}% deposit of ${formatPaise(p.deposit_paise)} is due before work starts. The balance of ${formatPaise(p.balance_paise)} is due before the site goes live on the client's domain.`,
        `Each invoice is due within ${pricing.terms.invoiceDueDays} days of its date, by bank transfer or UPI to the account printed on it.${lateFee}`,
        'Third-party costs (domain, paid plugins, stock images, advertising budget) are paid by the client directly to the provider unless the Proposal says otherwise.'
      ]
    },
    { heading: 'Client responsibilities', body: [`The client supplies text, photos, logo, business details and timely feedback (within ${t.feedback_days} days of each request), and confirms that it has the right to use everything it supplies.`, 'The client checks the accuracy of prices, claims and legal notices about its own business shown on the site, and keeps the accounts that hold its domain, hosting and listings secure.'] },
    { heading: 'Revisions', body: [`The fees include ${t.revision_rounds} round${t.revision_rounds === 1 ? '' : 's'} of revisions. A round is one consolidated list of changes. Further rounds are charged${extraRound ? ` at ${formatPaise(extraRound.price * 100)} per round` : ''} or quoted first if large.`, 'Changes that alter the agreed scope or structure are new work under clause 1.'] },
    { heading: 'Independent contractor', body: ['A&A works as an independent business, not as an employee, partner or agent of the client, and is responsible for its own taxes and tools. A&A may engage a freelancer under a written confidentiality agreement and remains responsible for their work.'] },
    { heading: "Hosting, domain and accounts in the client's name", body: ["The domain, hosting, Google Business Profile, Search Console, WhatsApp Business and any other accounts are opened in the client's name with the client's email as owner. A&A works as an invited user with the access it needs, and is removed at handover.", "A&A never asks for or keeps the client's passwords. The client pays providers directly and their own terms apply."] },
    { heading: 'Confidentiality', body: ["Each party keeps the other's non-public business, technical and financial information confidential and uses it only for this agreement. This survives the end of the agreement and does not cover information that is already public, independently known, or that the law requires to be disclosed."] },
    {
      heading: 'Data protection',
      body: [
        "For the personal data of the client's site visitors and customers, the client is the Data Fiduciary and A&A is a Data Processor under the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025. A&A processes that data only on the client's instructions and under the Data Processing Agreement between the parties, which forms part of this agreement where A&A keeps access after launch.",
        `For the client's own contact details, A&A is the Data Fiduciary and handles them as described in its privacy notice${real(b.site.url) ? ` at ${real(b.site.url)}/privacy` : ''}.`,
        'A&A tells the client within 24 hours of becoming aware of a breach affecting the client\'s data.'
      ]
    },
    {
      heading: 'Ownership and intellectual property',
      body: [
        'Once paid in full, the client owns the code, design and content A&A creates specifically for this project. Until then they remain A&A\'s.',
        'A&A keeps ownership of its reusable code, components and templates, and grants the client a permanent, non-exclusive, royalty-free licence to use them as part of this site. Fonts, icons, images and plugins stay under their own licences (for example the SIL Open Font License).',
        t.portfolio ? 'A&A may show the finished site in its portfolio unless the client asks it not to in writing.' : 'A&A will not show the site in its portfolio without the client\'s written permission.'
      ]
    },
    { heading: 'Warranty and bug fixes', body: [`A&A does the work with reasonable skill and care. For ${t.warranty_days} days after launch, A&A fixes free of charge any fault in its work that stops the site working as described in the Proposal.`, 'This does not cover changes made by anyone else, third-party services, hosting outages, new browsers released after launch, or content the client supplied. Other than this, the site is provided as delivered.'] },
    { heading: 'Limitation of liability', body: ["A&A's total liability under this agreement is limited to the fees the client has paid under it. Neither party is liable for indirect or consequential loss, such as lost profit or lost business.", 'The client is responsible for claims arising from content, data or instructions it supplies. Nothing in this agreement limits liability that cannot be limited under Indian law.'] },
    { heading: 'Force majeure', body: ['Neither party is liable for delay caused by events beyond its reasonable control, such as natural disasters, illness, internet or power outages or government action. The affected party tells the other promptly and resumes as soon as it reasonably can.'] },
    { heading: 'Cancellation and termination', body: [`Either party may end this agreement with ${t.cancellation_days} days' written notice. The client pays for work done up to the end date; the deposit is kept against that work. If A&A ends the agreement without the client being at fault, it refunds any amount paid for work not done.`, 'Either party may end it at once if the other seriously breaches it and does not fix the breach within 7 days of notice. On ending, A&A hands over the work the client has paid for.'] },
    { heading: 'Governing law and disputes', body: [`This agreement is governed by the laws of India. The parties will first try to settle any dispute by talking for 15 days; failing that, the courts at ${city} have exclusive jurisdiction.`] },
    {
      heading: 'Acceptance, electronic records and general terms',
      body: [
        'This agreement may be accepted electronically. The client accepts by typing its name and the date and ticking or writing "I agree" (in person, by email or by WhatsApp from its known number). Under section 10A of the Information Technology Act, 2000 a contract formed by electronic records is valid. Aadhaar-based e-sign is not needed. A&A keeps an unchangeable copy of the accepted text with the time of acceptance.',
        'This agreement and the Proposal are the whole agreement and replace earlier discussions. Changes must be in writing. If a part is found unenforceable, the rest still applies. Notices go to the email or WhatsApp number given in this agreement.'
      ]
    }
  ];
  const clientDetail = [s.client.contact_name ? `Represented by ${t.signatory_name || s.client.contact_name}${t.signatory_role ? `, ${t.signatory_role}` : ''}` : '', [s.client.city, s.client.state].filter(Boolean).join(', '), [s.client.phone, s.client.email].filter(Boolean).join(' · '), s.client.gstin ? `GSTIN: ${s.client.gstin}` : ''].filter(Boolean);
  return {
    number: s.number,
    title: 'Website services agreement',
    dated: s.dated,
    provider: {
      name: seller.legalName ? `${seller.legalName}${seller.tradeName ? ` (trading as ${seller.tradeName})` : ''}` : aa,
      detail: [real(b.legal.entityType), seller.address || [seller.city, seller.region].filter(Boolean).join(', '), [seller.phone, seller.email].filter(Boolean).join(' · '), seller.udyamNumber ? `Udyam: ${seller.udyamNumber}` : ''].filter(Boolean)
    },
    client: { name: s.client.business_name, detail: clientDetail },
    references: [`Proposal ${s.proposalNumber}, version ${s.proposalVersion}`, 'Data Processing Agreement (where A&A keeps access after launch)'],
    clauses: clauses.map((c, i) => ({ n: i + 1, ...c })),
    notice: LEGAL_NOTICE
  };
}
