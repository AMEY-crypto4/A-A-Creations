// Home page copy. Positioning lines come from the legacy KEEP list (docs/AUDIT.md §9).
import { business, getPackage } from '@aa/core';

const starter = getPackage('starter');

export const home = {
  meta: {
    title: `${business.brand.name}: we rebuild the websites you outgrew`,
    description:
      'Fast, modern, mobile-first websites and WhatsApp catalogues for local businesses in India. Fixed price, agreed before we start. Free website audit.'
  },
  hero: {
    eyebrow: 'Websites for local businesses in India',
    titleA: 'Your website is still stuck in 2014.',
    titleB: "Let's fix that.",
    lead: 'We rebuild outdated, one-page and DIY websites into fast, modern, mobile-first sites, with WhatsApp catalogues for businesses that sell. Fixed price, agreed before we start, and the code is yours once paid in full.',
    primary: 'Get a free website audit',
    secondary: 'See pricing',
    small: `No obligation · ${business.contact.replyPromise}`,
    // Floating glass cards around the hero illustration (decorative; the business is fictional).
    floats: {
      enquiryLabel: 'New enquiry · WhatsApp',
      enquiryBody: '2 items: Veg thali, Monthly plan',
      maps: 'Listed on Google Maps',
      mobileTitle: 'Mobile-first',
      mobileBody: 'Checked on small phones'
    }
  },
  slider: {
    caption: 'Illustration: a typical outdated site vs a rebuild.',
    fictional: 'Kesar Kitchen is a fictional business.',
    label: 'Before and after comparison',
    before: 'Before',
    after: 'After'
  },
  trust: [
    { title: 'Fixed price before we start — ever', body: 'You approve the scope and price in writing first.' },
    { title: 'You own what we make', body: 'Code and content are yours once paid in full.' },
    { title: 'Mobile-first, on every single build', body: 'Designed for the phone screen first.' },
    { title: `Starter sites launch in ${starter?.deliveryText ?? '5–7 days'}`, body: 'Bigger builds have a stated timeline too.' }
  ],
  signs: {
    eyebrow: '01 — The signs',
    title: 'How to tell your site is holding you back',
    lead: "If any of these sound familiar, customers may be choosing a competitor whose site simply looks more trustworthy.",
    items: [
      { title: "It's a single page", body: 'Everything crammed onto one scroll, with no proper pages for your services, prices or reviews.' },
      { title: 'Built on a free builder', body: 'A Wix, Weebly or sites.google.com address is fine to start, but it limits how professional and fast your site can be.' },
      { title: 'Broken on mobile', body: "Most people will find you on a phone. If the text is tiny or the buttons don't work, they leave." },
      { title: 'No clear way to contact you', body: 'No enquiry form, no click-to-call, no map. Visitors should not have to hunt for how to reach you.' },
      { title: 'Slow to load', body: 'Old templates and oversized photos make pages slow, and people give up on slow pages.' },
      { title: 'Hard for search tools to read', body: 'Google and AI assistants rely on clear, structured information about your business. Nobody can guarantee a ranking, but a messy site makes it harder.' }
    ]
  },
  offer: {
    eyebrow: '02 — What we build',
    // Chat illustration in the WhatsApp catalogue card (fictional item codes).
    chat: {
      label: 'Illustration: a customer asks about two catalogue items on WhatsApp, using their item codes.',
      lines: ['Prices for RG-12 and NK-04?', 'Both in stock. Shall I send a video?', 'Yes please']
    },
    title: 'Three ways we help a local business get found and get enquiries',
    items: [
      {
        title: 'Business websites',
        body: 'From a one-page relaunch to a multi-page site with booking or quote forms. Mobile-first, fast and easy to update.',
        href: '/services/',
        link: 'See what every build includes'
      },
      {
        title: 'WhatsApp catalogue sites',
        body: 'Customers browse your designs or products, pick several and send you the whole list on WhatsApp in one tap, with item codes.',
        href: '/services/#catalogue',
        link: 'How the catalogue works'
      },
      {
        title: 'Get found everywhere',
        body: 'Google Business Profile, WhatsApp Business, Instagram and directory listings, set up properly. No website needed to start.',
        href: '/pricing/#addons',
        link: 'See listing services'
      }
    ]
  },
  industries: {
    eyebrow: '03 — Who we build for',
    title: 'Built for the way your customers already shop',
    lead: 'Each industry gets its own layout, catalogue labels and enquiry flow. Jewellers, clinics and shops have a ready bundle and a live demo.',
    demoLabel: 'Live demo',
    all: 'All industries'
  },
  pricing: {
    eyebrow: '04 — Pricing',
    title: 'Fixed prices, no surprises',
    lead: 'Every site is quoted around the features you pick. Here are the starting points.',
    link: 'Full pricing, add-ons and quote builder'
  },
  process: {
    eyebrow: '05 — Process',
    title: 'From outdated to launched, in four steps',
    steps: [
      { title: 'Free audit', body: "We review your current site (or your Instagram, or your competitor's site) and send you a short, plain-English summary of what's working and what isn't." },
      { title: 'Fixed quote', body: 'You pick the features you actually need. One written price before we start; anything extra is quoted before we do it.' },
      { title: 'Build & review', body: 'We build your site and share a private preview link. You send feedback in the review rounds your package includes.' },
      { title: 'Launch & support', body: 'We connect your domain, go live, and stay on for a free support window to fix anything and make small tweaks.' }
    ]
  },
  demos: {
    eyebrow: '06 — See it working',
    title: 'No borrowed logos. Three working demos instead.',
    lead: "We're a new studio, so we won't show you clients we don't have. These demo sites are for fictional businesses, built with the same toolkit we use for real ones. Try the WhatsApp basket.",
    workLink: 'Why our Work page is empty (for now)'
  }
};
