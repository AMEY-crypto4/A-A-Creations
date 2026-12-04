// Privacy Notice, written from docs/DATA-MAP.md and the real form fields (DECISIONS P-7).
// Retention periods are the DATA-MAP proposals (owner to confirm, O-3). Trusted HTML; data escaped.
import { business, escapeHtml as e } from '@aa/core';
import type { LegalSection } from './terms.ts';

const g = business.grievance;
const email = `<a href="mailto:${e(business.contact.email)}">${e(business.contact.email)}</a>`;
const phone = `<a href="tel:${e(business.contact.phoneE164)}">${e(business.contact.phoneDisplay)}</a>`;

export const privacy = {
  meta: {
    title: 'Privacy Notice',
    description: `What personal data ${business.brand.name} collects, why, how long we keep it, who we share it with, and how to withdraw consent, use your rights or complain.`
  },
  title: 'Privacy Notice',
  intro: `This notice explains, in plain language, what personal data ${e(business.brand.name)} collects, why, how long we keep it, who we share it with, and how you can withdraw consent, use your rights or complain.`,
  disclaimer:
    'This notice describes what we actually do. It is not legal advice, and it has not yet been reviewed by a lawyer.',
  glance: {
    title: 'At a glance',
    items: [
      'We collect only what you send us: your name, phone or email, business name, website or Instagram link and your message.',
      'We use it to reply to you and prepare your audit or quote. Marketing only if you tick a separate, optional box.',
      'No analytics, no advertising trackers, no cookies on this site.',
      'Enquiries that do not become projects are deleted 12 months after your last message.',
      'You can withdraw consent, see, correct or delete your data at any time. We reply within 30 days.'
    ]
  },
  sections: [
    {
      id: 'who',
      title: 'Who we are',
      html: `<p>${e(business.legal.tradeName)} is a ${e(business.legal.entityType.toLowerCase())} based in ${e(business.location.city)}, ${e(business.location.region)}, India. For the data described here, we decide why and how it is used (we are the "Data Fiduciary").</p><p>Contact: ${email}, phone or WhatsApp ${phone}. Grievance Officer: ${e(g.officerName)} (${e(g.email)}). See <a href="/grievance/">Grievance Redressal</a>.</p>`
    },
    {
      id: 'collect',
      title: 'What we collect, and why',
      html: `<h3>Enquiry and free audit forms</h3><table class="legal-table"><caption class="visually-hidden">Data collected by our forms</caption><thead><tr><th scope="col">Data</th><th scope="col">Why we need it</th></tr></thead><tbody><tr><td>Your name</td><td>To address you in our reply</td></tr><tr><td>Email and/or phone number</td><td>To reply by email, call, SMS or WhatsApp. At least one is needed.</td></tr><tr><td>Business name</td><td>To know which business the request is about</td></tr><tr><td>Website or Instagram link</td><td>To look at your current presence before replying. We open the link ourselves; our server never fetches it.</td></tr><tr><td>Your message (including any estimate you built)</td><td>To understand what you need</td></tr><tr><td>Your consent choices, your confirmation that you are 18 or older, the version of this notice you saw, the time you sent the form and the page you sent it from</td><td>To prove what you agreed to, and when</td></tr></tbody></table><p>We do not collect your IP address, device details, location or browsing history through our forms. To stop spam, our server briefly uses a one-way scrambled (hashed) version of your IP address in memory to limit repeated submissions; it is not stored.</p><h3>WhatsApp, email and phone</h3><p>If you contact us directly, we receive what you choose to send, plus your phone number or email address and, on WhatsApp, your profile name and photo. We use it only to reply to you.</p><h3>Clients</h3><p>If you become a client, we also keep what we need for the project and for billing: names and contact details of the people we work with, your billing details on quotes and invoices, and project messages and files.</p><h3>Visiting this website</h3><p>We use no analytics, no advertising trackers and no cookies. Our host, Netlify, processes technical data (such as IP address, browser type and the page requested) in its server logs to deliver and protect the site. See our <a href="/cookies/">Cookie Policy</a>.</p><h3>What we never collect</h3><p>Aadhaar, PAN, bank or card numbers, passwords, or medical details. If you send any of these by mistake, we delete them within 24 hours from every copy we control.</p>`
    },
    {
      id: 'basis',
      title: 'Your consent, and other reasons we may use data',
      html: `<p>We use your enquiry details because you consent to it when you tick the required box on our forms. Marketing (occasional tips and offers) needs a separate, optional consent; it is never bundled with the first. We keep invoices and payment records because tax law requires it.</p>`
    },
    {
      id: 'sharing',
      title: 'Who we share it with',
      html: `<p>We do not sell, rent or trade your personal data. We use a few service providers to run our business; each sees only what it needs:</p><ul><li><strong>Netlify, Inc.</strong> (USA): hosts this website and stores form submissions (Netlify Forms). Netlify may check submissions with a spam filter.</li><li><strong>Google LLC</strong> (USA): our email (Gmail), where form notifications and replies arrive.</li><li><strong>WhatsApp / Meta</strong>: if you message us on WhatsApp or tap a WhatsApp button, WhatsApp's own privacy policy applies to that chat.</li><li><strong>Payment providers</strong>: if you pay us online, the bank, UPI app or hosted payment page you use processes the payment. We never see your card details.</li></ul><p>We may also disclose data where the law requires it, for example to a court or a government authority acting lawfully.</p>`
    },
    {
      id: 'where',
      title: 'Where your data is stored',
      html: `<p>Our providers store data on their own servers, which may be outside India (mainly in the USA). We prefer providers that offer storage in India when we add new tools, and we list every provider here.</p>`
    },
    {
      id: 'retention',
      title: 'How long we keep it',
      html: `<table class="legal-table"><caption class="visually-hidden">Retention periods</caption><thead><tr><th scope="col">Data</th><th scope="col">How long</th></tr></thead><tbody><tr><td>Enquiries and audit requests that do not become projects</td><td>12 months after your last message to us</td></tr><tr><td>Marketing permission</td><td>Until you withdraw it, or 24 months after your last contact with us</td></tr><tr><td>Records of your consent</td><td>As long as the data they cover, plus 3 years, to prove what you agreed to</td></tr><tr><td>Client contact and project records</td><td>24 months after the project's support window ends, or after your last contact</td></tr><tr><td>Invoices and payment records</td><td>As long as tax law requires</td></tr><tr><td>Data from someone under 18 without a parent's consent</td><td>Deleted within 14 days of us finding out</td></tr></tbody></table><p>When we delete data, copies in our backups disappear as those backups age out, within 30 days.</p>`
      // TODO(real-content) owner to confirm these retention periods (docs/DATA-MAP.md §4, O-3).
    },
    {
      id: 'rights',
      title: 'Your rights',
      html: `<p>You can ask us at any time to:</p><ul><li>tell you what personal data we hold about you and who we shared it with;</li><li>correct, complete or update it;</li><li>delete it (except records we must keep by law, such as invoices);</li><li>stop using it for marketing, or withdraw your consent altogether;</li><li>let someone you nominate act for you if you die or become unable to act (from 13 May 2027, under the DPDP Act).</li></ul><p>Use our <a href="/privacy/request/">data request page</a>, email ${email} or message us on WhatsApp ${phone}. To protect your data, we confirm requests by replying to the email or phone number we already have for you. We never ask for ID documents. We reply within ${g.resolveWithinDays} days.</p>`
    },
    {
      id: 'withdraw',
      title: 'Withdrawing consent',
      html: `<p>Withdrawing is as easy as giving consent: use the one-step <a href="/privacy/request/#withdraw">stop marketing messages</a> form, email us, or reply "STOP" on WhatsApp. We stop using your data on the day we confirm the request and delete it from our active records within 7 days, unless the law requires us to keep part of it. Withdrawing does not affect what we did before you withdrew.</p>`
    },
    {
      id: 'security',
      title: 'How we protect it',
      html: `<p>This site uses HTTPS, strict security headers and spam protection, and our forms collect as little as possible. Only the owner of ${e(business.legal.tradeName)} can see enquiries. We take reasonable steps to keep data secure, but no method of sending or storing data over the internet is completely secure.</p>`
    },
    {
      id: 'children',
      title: 'Children',
      html: `<p>Our services are for business owners and adults. We do not knowingly collect personal data from anyone under 18. If we learn that we have, we stop using it and delete it unless a parent or guardian gives verifiable consent.</p>`
    },
    {
      id: 'law',
      title: 'The law we follow',
      html: `<p>Today, the Information Technology Act, 2000 and the SPDI Rules, 2011 apply to how we handle personal data. India's Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 bring most of their duties into force on 13 May 2027. We have designed our forms and records with those rules in mind.</p>`
    },
    {
      id: 'complaints',
      title: 'Complaints',
      html: `<p>If you are unhappy with how we handled your data, contact our Grievance Officer first (see <a href="/grievance/">Grievance Redressal</a>). We acknowledge complaints within ${g.acknowledgeWithinDays} days and aim to resolve them within ${g.resolveWithinDays} days. Once the Data Protection Board of India accepts complaints (expected from 13 May 2027), you can also complain to the Board.</p>`
    },
    {
      id: 'language',
      title: 'Language',
      html: `<p>This notice is in English. If you would like it explained in Hindi or Marathi, contact us and we will help.</p>`
    },
    {
      id: 'changes',
      title: 'Changes to this notice',
      html: `<p>When we change this notice we publish a new version with a new version number and date at the top of this page. Each form submission records the version you saw.</p>`
    }
  ] as LegalSection[]
};
