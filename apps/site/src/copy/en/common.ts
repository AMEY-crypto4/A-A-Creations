// Shared English copy: navigation, footer, form labels and the short privacy notice beside forms.
// To add Hindi or Marathi later, copy this folder to copy/hi or copy/mr and translate the strings.
import { business, pricing } from '@aa/core';

export const locale = { lang: 'en-IN', ogLocale: 'en_IN', dir: 'ltr' } as const;

export const nav = {
  label: 'Main',
  menu: 'Menu',
  close: 'Close',
  cta: 'Free website audit',
  items: [
    { href: '/services/', label: 'Services' },
    { href: '/pricing/', label: 'Pricing' },
    { href: '/industries/', label: 'Industries' },
    { href: '/work/', label: 'Work' },
    { href: '/about/', label: 'About' },
    { href: '/faq/', label: 'FAQ' },
    { href: '/contact/', label: 'Contact' }
  ]
};

export const footer = {
  blurb: 'Modern websites and WhatsApp catalogues for local businesses that outgrew their old site.',
  based: `Based in ${business.location.city}, working with businesses across ${business.location.areaServed}.`,
  columns: {
    site: 'Site',
    industries: 'Industries',
    legal: 'Legal',
    contact: 'Contact'
  },
  siteLinks: [
    { href: '/services/', label: 'Services' },
    { href: '/pricing/', label: 'Pricing' },
    { href: '/audit/', label: 'Free website audit' },
    { href: '/work/', label: 'Work' },
    { href: '/insights/', label: 'Insights' },
    { href: '/about/', label: 'About' },
    { href: '/faq/', label: 'FAQ' },
    { href: '/contact/', label: 'Contact' }
  ],
  legalLinks: [
    { href: '/terms/', label: 'Terms' },
    { href: '/privacy/', label: 'Privacy Notice' },
    { href: '/cookies/', label: 'Cookie Policy' },
    { href: '/grievance/', label: 'Grievance Redressal' },
    { href: '/privacy/request/', label: 'Your data rights' },
    { href: '/security/', label: 'Security' }
  ],
  priceNote: 'Prices shown in INR. Approx. USD conversions for reference only.',
  rights: 'All rights reserved.'
};

export const whatsapp = {
  float: 'Chat on WhatsApp',
  floatLabel: 'Chat on WhatsApp (opens in a new tab)'
};

export const ctaBand = {
  eyebrow: 'Free, no-obligation audit',
  title: "Send us your website (or your competitor's).",
  body: "We'll tell you what's working, what isn't, and what it would cost to fix, before you commit to anything.",
  primary: 'Get your free audit',
  whatsapp: 'Ask on WhatsApp'
};

/** Short notice shown beside every form (full text: /privacy/). Retention periods: docs/DATA-MAP.md. */
export const formNotice = {
  title: 'How we use these details',
  // TODO(real-content) owner to confirm the 12-month retention period (docs/DATA-MAP.md RT-ENQ, O-3).
  body: [
    'We use these details only to reply to you and prepare your audit or quote.',
    "If you don't become a client, we delete them 12 months after your last message.",
    'They are stored with Netlify, a US company, so they may be held outside India.',
    'You can withdraw consent or ask us to delete your data at any time.'
  ],
  links: {
    privacy: 'Privacy Notice',
    grievance: 'Grievance Redressal'
  }
};

export const form = {
  legend: 'Your details',
  name: { label: 'Your name', hint: '' },
  email: { label: 'Email', hint: '' },
  phone: { label: 'Phone or WhatsApp number', hint: 'With country code if outside India.' },
  contactHint: 'Give us an email or a phone number (or both) so we can reply.',
  business: { label: 'Business name' },
  website: { label: 'Website or Instagram link', hint: 'For example yourshop.in or instagram.com/yourshop. A competitor’s site is fine too.' },
  message: {
    contact: { label: 'How can we help?', hint: 'A few lines is plenty. Please do not include ID, PAN, bank or card numbers.' },
    audit: { label: 'Anything we should know? (optional)', hint: 'For example what you sell, or what annoys you about your current site.' }
  },
  optional: '(optional)',
  required: '(required)',
  consentService:
    'I am 18 or older, and I agree that A&A Creations may use these details to reply to my enquiry and prepare my audit or quote, as described in the',
  consentServiceLink: 'Privacy Notice',
  ageHelp: 'Our services are for business owners and adults. If you are under 18, please ask a parent or guardian to contact us instead.',
  consentMarketing: 'Optional: send me occasional tips and offers by email or WhatsApp. I can stop these at any time.',
  honeypot: "Leave this field empty if you're human",
  submit: { contact: 'Send enquiry', audit: 'Request my free audit' },
  sending: 'Sending…',
  errorsTitle: 'Please fix the following:',
  networkError: `We couldn't send your message. Please try again, or email ${business.contact.email} or WhatsApp ${business.contact.phoneDisplay}.`,
  quotePrefilled: 'We added your estimate to the message. Edit it as you like.',
  packagePrefilled: 'We noted the package you picked in the message.',
  orReach: 'Prefer to talk?'
};

export const priceUnits = {
  oneTime: 'one-time',
  perMonth: '/month'
};

export const gstNote = pricing.gstNote;
export const usdNote = pricing.usd.note;
