// Terms of service. Built from the legacy terms (KEEP #21, #22) and the 13-clause agreement tool,
// adapted to India and INR. Every number comes from content/*.json. Trusted HTML; data is escaped.
// Not reviewed by a lawyer yet (docs/COMPLIANCE.md, "Needs legal review").
import { business, pricing, getAddon, getPackage, formatINR, publicValue, escapeHtml as e } from '@aa/core';

const dep = pricing.terms.depositPercent;
const extraRevision = getAddon('extra-revision');
const starter = getPackage('starter');
const growth = getPackage('growth');
const custom = getPackage('custom');
const pkgs = [starter, growth, custom].filter((p) => !!p);
const deliveryList = pkgs.map((p) => `${e(p!.name)} ${e(p!.deliveryText)}`).join(', ');
const supportList = pkgs.map((p) => `${e(p!.name)} ${p!.supportDays} days`).join(', ');
const revisionList = pkgs.map((p) => `${e(p!.name)} ${p!.revisionRounds}`).join(', ');
const gstLine = business.legal.gstRegistered && publicValue(business.legal.gstin)
  ? `${e(business.legal.tradeName)} is registered for GST (GSTIN ${e(business.legal.gstin)}). ${e(pricing.gstNote)}`
  : `${e(pricing.gstNote)} ${e(business.legal.tradeName)} is not registered for GST at present, so no GST is added today. If that changes, GST will appear as a separate line on quotes and invoices issued after registration.`;

export interface LegalSection {
  id: string;
  title: string;
  html: string;
}

export const terms = {
  meta: {
    title: 'Terms of service',
    description: `The terms ${business.brand.name} works on: quotes, the ${dep}% deposit, revisions, delivery, ownership, refunds, accounts, data processing and governing law.`
  },
  title: 'Terms of service',
  intro: `Please read these terms before you engage ${e(business.brand.name)} for any project. They are written in plain language. If a signed quote or agreement for your project says something different, the signed document wins.`,
  disclaimer:
    'These terms explain how we work. They are not legal advice to you, and they have not yet been reviewed by a lawyer. If you need advice on your own situation, please speak to a lawyer.',
  sections: [
    {
      id: 'scope',
      title: 'Who these terms cover',
      html: `<p>These terms govern any website design, development or related service (the "Services") provided by ${e(business.legal.tradeName)} ("we", "us") to a client ("you"). By approving a written quote or paying a deposit, you accept these terms.</p>`
    },
    {
      id: 'quotes',
      title: 'Scope and quotes',
      html: `<p>Every project begins with a written quote describing the exact scope, the package or add-ons included, the timeline and the price. Work begins only once you approve the quote in writing (email, WhatsApp or a signed quote) and pay the agreed deposit. Any request outside the approved scope is quoted separately before we proceed; we do not bill for extra work you have not approved.</p><p>A quote is valid for ${pricing.terms.quoteValidDays} days from the date on it. Estimates from the quote builder on our website are not quotes or offers.</p>`
    },
    {
      id: 'payment',
      title: 'Payment',
      html: `<p>Unless agreed otherwise in writing, ${dep}% of the project price is due up front as a deposit to begin work, and the remaining ${100 - dep}% is due before final files and domain handover. Invoices are due within ${pricing.terms.invoiceDueDays} days of the invoice date. Payment methods are shown on each invoice; online payments go through a hosted payment page, so we never see your card details.</p><p>Prices are quoted in INR. Approximate figures in other currencies, shown anywhere, are for reference only and are not binding.</p><p>Add-ons are billed as described in your quote. Monthly plans (Care Plan, Growth Plan) are billed monthly in advance. You can cancel a monthly plan at any time; the cancellation takes effect at the end of the month already paid.</p><p>If a payment is overdue, we may pause work, or hold the handover of final files and the domain, until it is paid.</p>`
    },
    {
      id: 'tax',
      title: 'Taxes',
      html: `<p>${gstLine}</p>`
    },
    {
      id: 'revisions',
      title: 'Revisions',
      html: `<p>Each package includes a set number of revision rounds (${revisionList}). A "revision round" means a consolidated set of change requests reviewed together. Additional rounds are billed at ${e(formatINR(extraRevision?.price ?? 0))} per round, as listed on our <a href="/pricing/">Pricing page</a> at the time of the request.</p>`
    },
    {
      id: 'delivery',
      title: 'Delivery and timelines',
      html: `<p>Typical delivery times are: ${deliveryList}. Delivery estimates assume timely feedback and content from you (photos, text, logo and so on). Delays in providing requested material extend the delivery date by the same amount. If we are running late for reasons on our side, we will tell you as early as we can and agree a new date with you.</p><p>If a project is paused for more than 30 days while we wait for material or feedback from you, we may move it out of our schedule and agree a new start date with you when you are ready.</p>`
      // TODO(real-content) owner to confirm the 30-day pause rule.
    },
    {
      id: 'acceptance',
      title: 'Review, acceptance and launch',
      html: `<p>Before launch we share a private preview of the finished site. You review it and confirm in writing (email or WhatsApp) that it is ready to go live. Launch happens after your confirmation and the final payment.</p>`
    },
    {
      id: 'refunds',
      title: 'Cancellation and refunds',
      html: `<p><strong>Before work begins:</strong> if you cancel before any design or development work has started, your deposit is refunded in full, less any payment gateway fees already incurred.</p><p><strong>After work has started:</strong> the deposit becomes non-refundable once work begins, as it covers time and resources already committed. If you cancel mid-project, you will be invoiced for work completed beyond the deposit amount, calculated on a pro-rata basis against the total quoted price.</p><p><strong>After delivery:</strong> once the final site is delivered and the balance is paid, the engagement is complete and is not eligible for a refund. Post-launch issues are covered instead by your package's free support window.</p><p>Refunds are paid to the account the payment came from, within 14 days of agreeing the amount.</p>`
      // TODO(real-content) owner to confirm the 14-day refund timeline.
    },
    {
      id: 'ownership',
      title: 'Ownership and intellectual property',
      html: `<p>You own the code and content we make for you once paid in full. Full ownership of the final source code, design files and content created specifically for your project transfers to you on receipt of full and final payment. Until then, all work remains the property of ${e(business.legal.tradeName)}.</p><p>Third-party assets used in your project (such as stock photography, fonts or plugins) remain subject to their own licences, which we will tell you about. We keep ownership of our own reusable tools, components and templates that existed before your project; you get a permanent, royalty-free licence to use them as part of your site.</p><p>We will show your project in our portfolio only with your permission.</p>`
    },
    {
      id: 'not-included',
      title: 'What is not included',
      html: `<p>Unless explicitly listed in your quote, the following are not included:</p><ul>${pricing.terms.notIncluded.map((i) => `<li>${e(i)}</li>`).join('')}</ul><p>Copywriting, logo design, extra pages and ongoing SEO or marketing are available as paid add-ons on our <a href="/pricing/">Pricing page</a>.</p>`
    },
    {
      id: 'support',
      title: 'Post-launch support',
      html: `<p>Each package includes a free support window (${supportList}) covering bug fixes and minor tweaks to what was delivered. It does not cover new features, new pages, or content changes beyond minor text or image swaps. After the support window, ongoing help is available through a paid monthly plan or per-request billing, quoted before we start.</p>`
    },
    {
      id: 'client-content',
      title: 'Your content and responsibilities',
      html: `<p>You are responsible for the accuracy and legality of all content, images and information you give us to publish on your behalf, and for holding the necessary rights or licences to that content. This includes permission from people who appear in photos and from anyone whose review or testimonial you ask us to publish. We will not publish reviews, statistics or claims that you cannot confirm are true.</p>`
    },
    {
      id: 'accounts',
      title: 'Third-party services and account ownership',
      html: `<p>Domains, hosting, Google Business Profile, WhatsApp Business, social media and directory accounts are registered in your name, with your email as the owner. You pay third-party providers directly unless your quote says otherwise, and their own terms and prices apply.</p><p>Third parties (for example Google, Meta, Netlify, Zomato, Swiggy, Practo or Justdial) decide their own approvals, verifications, rankings and outages. We cannot control or guarantee their decisions.</p><p>We never ask for your passwords, and we never collect Aadhaar, PAN, bank or card details or KYC documents. Where a platform needs documents, you upload them directly to that platform. If you need us to work in an account, add us as a user.</p>`
    },
    {
      id: 'data-processing',
      title: 'Data protection: our role on your site',
      html: `<p>Your website may collect personal data from your customers (for example through an enquiry form). For that data, <strong>you are the Data Fiduciary</strong>: you decide why and how it is used. Where we host, operate or can access that data for you, <strong>we act as your Data Processor</strong> and:</p><ul><li>process it only on your documented instructions and only to provide the Services;</li><li>keep it confidential and protect it with reasonable security safeguards;</li><li>tell you without undue delay if we become aware of a personal data breach affecting it;</li><li>help you respond to your customers' requests to access, correct or erase their data;</li><li>delete it, or return it to you, when our work ends, unless the law requires us to keep it.</li></ul><p>On request we sign a short data processing agreement with you and give you a plain-language privacy notice and consent text for your site. For data we collect about you as our own client, see our <a href="/privacy/">Privacy Notice</a>.</p>`
    },
    {
      id: 'confidentiality',
      title: 'Confidentiality',
      html: `<p>Each party will keep the other's non-public business, technical and financial information confidential and use it only to perform the project. This continues after the project ends. It does not apply to information that is already known, becomes public through no fault of the receiving party, or must be disclosed by law.</p>`
    },
    {
      id: 'liability',
      title: 'No guaranteed outcomes, and limitation of liability',
      html: `<p>We aim to deliver a functioning, tested website, but we do not guarantee specific business outcomes (for example traffic, leads, sales, search rankings or AI recommendations). We perform the work with reasonable skill and care.</p><p>Our total liability for any claim arising from a project is limited to the amount you paid for that specific project. We are not liable for indirect or consequential losses, such as lost profits. Nothing in these terms limits any liability that cannot be limited under Indian law.</p>`
    },
    {
      id: 'termination',
      title: 'Ending the work',
      html: `<p>Either of us may end a project by written notice (email or WhatsApp). We may also end it if an invoice stays unpaid after a reminder, if we are asked to publish unlawful content, or if communication becomes abusive. When a project ends, you pay for work done up to that date (see Cancellation and refunds), and we hand over everything you have paid for.</p>`
    },
    {
      id: 'force-majeure',
      title: 'Events beyond our control',
      html: `<p>Neither party is liable for delay or failure to perform caused by events beyond its reasonable control, including natural disasters, illness, internet or power outages, or government action. The affected party will tell the other promptly and resume as soon as reasonably possible.</p>`
    },
    {
      id: 'law',
      title: 'Governing law and disputes',
      html: `<p>These terms are governed by the laws of India. Any dispute will first be addressed through good-faith discussion; you can also use our <a href="/grievance/">grievance route</a>. Disputes that remain unresolved fall under the exclusive jurisdiction of the courts at ${e(business.legal.jurisdictionCity)}.</p>`
    },
    {
      id: 'general',
      title: 'General',
      html: `<p>These terms, together with your approved quote, are the entire agreement between us for the project. Approval by email or WhatsApp counts as written approval. If any part of these terms is found unenforceable, the rest stays in effect. Neither party may transfer the agreement to someone else without the other's written consent. Notices may be sent by email to the addresses each party has provided.</p>`
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      html: `<p>We may update these terms from time to time. The version in effect at the time you approve a quote applies to that project. Each version has a version number at the top of this page.</p>`
    }
  ] as LegalSection[]
};
