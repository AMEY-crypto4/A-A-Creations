// Cookie Policy and Grievance Redressal copy. Trusted HTML; data escaped.
import { business, escapeHtml as e } from '@aa/core';
import type { LegalSection } from './terms.ts';

const g = business.grievance;

export const cookies = {
  meta: {
    title: 'Cookie Policy',
    description: `${business.brand.name} sets no cookies. Two small, essential browser-storage items remember your currency and quote choices on your own device.`
  },
  title: 'Cookie Policy',
  intro: 'Short version: this website sets no cookies, runs no analytics and loads nothing from third parties.',
  disclaimer: 'This policy describes what our site does. It is not legal advice.',
  storageTable: {
    caption: 'Items this site stores in your browser',
    headers: ['Name', 'What it holds', 'Why', 'How long'],
    rows: [
      ['aa:currency', 'INR or USD', 'Remembers whether you chose to see prices in INR or approximate USD on the pricing page.', 'Until you clear it'],
      ['aa:quote', 'The text summary of an estimate you built', 'Copies your estimate into the enquiry form when you choose "Send this as an enquiry". Cleared after you send the form.', 'Until you send the form or clear it']
    ]
  },
  sections: [
    {
      id: 'cookies',
      title: 'Cookies',
      html: `<p>We do not set any cookies, first-party or third-party. We do not use analytics, advertising, social media pixels, session replay or fingerprinting. Because nothing non-essential runs, there is no cookie banner to click.</p>`
    },
    {
      id: 'local-storage',
      title: 'Browser storage (localStorage)',
      html: `<p>Two features use your browser's local storage. Both are essential to features you ask for, stay on your device, and are never sent to us unless you submit a form yourself. Neither contains your name or contact details.</p>`
    },
    {
      id: 'third-parties',
      title: 'Third parties',
      html: `<p>Our fonts, scripts and images are served from our own website, so loading a page does not contact Google, Facebook or any other third party. If you tap a WhatsApp, phone or email link, that app takes over and its own policies apply.</p><p>The demo sites under <code>/demos/</code> follow the same rule: no cookies, and any enquiry basket is kept only in your browser.</p>`
    },
    {
      id: 'control',
      title: 'How to clear it',
      html: `<p>You can clear stored items at any time in your browser settings ("Clear browsing data" or "Site data"), or use private browsing so nothing is kept.</p>`
    },
    {
      id: 'changes',
      title: 'Changes',
      html: `<p>If we ever add analytics or anything non-essential, we will update this policy first and ask for your consent before it runs.</p>`
    }
  ] as LegalSection[]
};

export const grievance = {
  meta: {
    title: 'Grievance Redressal',
    description: `How to raise a complaint with ${business.brand.name} about your data or our service: Grievance Officer, timelines and escalation.`
  },
  title: 'Grievance Redressal',
  intro: 'If something has gone wrong, with your personal data or with our service, tell us. This page explains who handles complaints, how fast we respond and where you can go next.',
  disclaimer: 'This page describes our process. It is not legal advice.',
  officer: {
    title: 'Grievance Officer',
    rows: [
      { label: 'Name', value: g.officerName },
      { label: 'Role', value: g.officerRole },
      { label: 'Email', value: g.email, href: `mailto:${g.email}` },
      { label: 'Phone / WhatsApp', value: business.contact.phoneDisplay, href: `tel:${business.contact.phoneE164}` },
      { label: 'Hours', value: business.contact.hours }
    ]
  },
  timeline: [
    { value: `${g.acknowledgeWithinDays} days`, label: 'We acknowledge your complaint' },
    { value: `${g.resolveWithinDays} days`, label: 'We aim to resolve it, and tell you the outcome' }
  ],
  sections: [
    {
      id: 'how',
      title: 'How to complain',
      html: `<ol><li>Use our <a href="/privacy/request/?type=grievance">data request page</a> and choose "Raise a grievance", email <a href="mailto:${e(g.email)}">${e(g.email)}</a> with the subject "Grievance", or send a WhatsApp message to ${e(business.contact.phoneDisplay)}.</li><li>Tell us what happened, when, and what you would like us to do. If it is about data, tell us the email or phone number you used with us.</li><li>We confirm it is you by replying to the contact details we already have. We never ask for ID documents.</li></ol><p>Please do not send Aadhaar, PAN, bank or card numbers, or passwords. We never need them.</p>`
    },
    {
      id: 'covers',
      title: 'What you can raise',
      html: `<ul><li>A request to see, correct, update or delete your personal data, or to withdraw consent (see our <a href="/privacy/#rights">Privacy Notice</a>).</li><li>A complaint about how we handled your data.</li><li>A complaint about our service, a quote or an invoice.</li></ul>`
    },
    {
      id: 'escalation',
      title: 'If you are not satisfied',
      html: `<p>Please give us the chance to fix it first. If you are not satisfied with our answer, you may escalate a data protection complaint to the Data Protection Board of India once it starts accepting complaints from the public (expected from 13 May 2027, when the main duties of the Digital Personal Data Protection Act, 2023 come into force). Until then, our Grievance Officer handles complaints under the Information Technology Act, 2000 and the SPDI Rules, 2011.</p>`
      // TODO(real-content) add the Board's complaint link once the Board publishes a complaint route.
    },
    {
      id: 'clients',
      title: 'Sites we build for clients',
      html: `<p>If your complaint is about a website we built for another business (for example a shop or clinic), that business is responsible for your data. Contact them first; their site's privacy notice lists their contact. If they ask us to help, we will.</p>`
    }
  ] as LegalSection[]
};
