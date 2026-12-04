// Copy for the data-rights request page (/privacy/request/), its confirmation page, and the
// security / responsible-disclosure page (/security/).
import { business } from '@aa/core';

const g = business.grievance;

export const rightsRequest = {
  meta: {
    title: 'Your data rights: make a request',
    description: `Ask ${business.brand.name} to show, correct or delete your personal data, withdraw consent, nominate someone, or raise a grievance. Free, and we reply within ${g.resolveWithinDays} days.`
  },
  hero: {
    eyebrow: 'Privacy',
    title: 'Your data, your call',
    lead: `Use this page to see, correct or delete the personal data we hold about you, to withdraw consent, to nominate someone to act for you, or to raise a grievance. It is free. We acknowledge requests within ${g.acknowledgeWithinDays} days and respond within ${g.resolveWithinDays} days.`
  },
  types: [
    { id: 'access', label: 'See my data', body: 'A summary of the personal data we hold about you and what we use it for.' },
    { id: 'correction', label: 'Correct or update it', body: 'Tell us what is wrong or out of date, and what it should say.' },
    { id: 'erasure', label: 'Delete my data', body: 'We delete it unless the law requires us to keep a record (for example invoices).' },
    { id: 'withdraw-consent', label: 'Withdraw consent', body: 'Stop using your details for marketing, or for anything based on your consent.' },
    { id: 'nominate', label: 'Nominate someone', body: 'Name a person who can use your rights for you if you die or cannot act yourself.' },
    { id: 'grievance', label: 'Raise a grievance', body: 'Complain about how we handled your data or a request.' }
  ],
  form: {
    title: 'Make a request',
    typeLegend: 'What would you like us to do?',
    contactLegend: 'The email or phone number you used with us (one is enough)',
    detailsLabel: 'Details (optional for some requests)',
    detailsHint:
      'Needed for corrections, nominations and grievances. Please do not include ID, PAN, bank or card numbers: we never need them, and we will confirm it is you by replying to the contact details we already hold.',
    notice: 'We use these details only to handle your request and to keep a record that we did. More in our',
    submit: 'Send request'
  },
  withdraw: {
    title: 'Stop marketing messages',
    body: 'One step, no reason needed. Give the email or phone number you used with us and we stop sending tips and offers to it.',
    legend: 'Email or phone number to remove from marketing (one is enough)',
    message: 'Please stop all marketing messages to me (withdrawal of marketing consent).',
    submit: 'Stop marketing messages',
    other: 'You can also reply "stop" to any marketing message from us, or email us. This does not affect replies to your own enquiries.'
  },
  how: {
    title: 'What happens next',
    steps: [
      `We acknowledge your request within ${g.acknowledgeWithinDays} days.`,
      'We confirm it is you by replying to the email or phone number we already hold. We never ask for ID documents.',
      `We complete the request, or explain why we cannot, within ${g.resolveWithinDays} days.`,
      'If you are not satisfied, you can escalate it, as described on our Grievance Redressal page.'
    ]
  },
  other: {
    title: 'Prefer email or WhatsApp?',
    body: `Email ${g.email} with the subject "Data request", or send a WhatsApp message. Both work just as well as this form.`
  }
};

export const requestReceived = {
  meta: { title: 'Request received', description: 'Your data-rights request reached A&A Creations.' },
  title: 'Request received.',
  lead: `We acknowledge requests within ${g.acknowledgeWithinDays} days and respond within ${g.resolveWithinDays} days. We will reply to the email or phone number you gave.`,
  back: 'Back to the Privacy Notice'
};

export const security = {
  meta: {
    title: 'Security and responsible disclosure',
    description: `How to report a security problem in the ${business.brand.name} website, what we ask of researchers, and what you can expect from us.`
  },
  hero: {
    eyebrow: 'Security',
    title: 'Found a security problem? Tell us.',
    lead: 'We take reports seriously and are grateful for them. This page explains how to report a vulnerability in this website and what to expect.'
  },
  sections: [
    {
      id: 'report',
      title: 'How to report',
      html: `<p>Email <a href="mailto:${business.contact.email}?subject=Security%20report">${business.contact.email}</a> with the subject "Security report". Please include what you found, the page or address involved, the steps to reproduce it, and what an attacker could do with it. Screenshots help.</p><p>Please do not include other people's personal data in your report. If you came across any, tell us what kind of data it was rather than copying it.</p>`
    },
    {
      id: 'scope',
      title: 'What is in scope',
      html: `<ul><li>This website and its pages, including the enquiry and data-request forms.</li><li>The demo sites under <code>/demos/</code>.</li></ul><p>Out of scope: third-party services we use (report those to the provider), denial-of-service, spam, social engineering, and physical attacks.</p>`
    },
    {
      id: 'rules',
      title: 'Please',
      html: `<ul><li>Test only against your own submissions, and keep form tests to a handful (they reach a real inbox).</li><li>Do not access, change or delete data that is not yours, and stop as soon as you reach someone else's data.</li><li>Do not run automated scanners at high volume or try to slow the site down.</li><li>Give us reasonable time to fix the problem before you tell anyone else.</li></ul>`
    },
    {
      id: 'promise',
      title: 'What we promise',
      html: `<ul><li>We acknowledge your report within ${g.acknowledgeWithinDays} days and keep you updated.</li><li>We will not take legal action against good-faith research that follows this page.</li><li>With your permission, we will thank you by name once the issue is fixed.</li></ul><p>We are a one-person studio, so we cannot offer paid bug bounties.</p>`
    }
  ],
  machine: 'A machine-readable version of this contact is at /.well-known/security.txt.'
};
