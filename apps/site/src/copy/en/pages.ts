// Copy for About, Work, Audit, Contact, Industries, Thanks, 404 and the form-error page.
import { business } from '@aa/core';

export const about = {
  meta: {
    title: 'About: a one-person web studio in Mumbai',
    description: `${business.brand.name} is a one-person web studio in ${business.location.city}. You talk to the person who builds your site. Fixed prices, honest promises, no lock-in.`
  },
  hero: {
    eyebrow: 'About',
    title: 'A one-person studio, on purpose',
    lead: `${business.brand.name} is run by ${business.owner.displayName}, ${business.owner.role.toLowerCase()}, from ${business.location.city}. When you hire us, the person you talk to is the person who builds your site.`
  },
  story: {
    title: 'Why A&A exists',
    paragraphs: [
      'Plenty of good local businesses are let down by their websites: a page that breaks on a phone, a free-builder address, a contact number nobody can tap. Their customers judge them by it anyway.',
      'Big agencies are priced for big companies. DIY builders leave the owner doing a designer’s job at night. A&A sits in between: a fixed, right-sized price, a site built properly, and a WhatsApp-first way to take enquiries that fits how customers in India already shop.',
      'We are new, and we say so. You won’t find invented clients, borrowed logos or made-up reviews on this site. When real projects launch, they will appear on the Work page with the owner’s permission.'
    ]
  },
  principles: {
    eyebrow: 'How we work',
    title: 'Six promises we can actually keep',
    items: [
      { title: 'A fixed price, in writing', body: 'You approve the scope and price before we start. Anything extra is quoted first.' },
      { title: 'You own it', body: 'Code and content we make for you are yours once paid in full. Domains and hosting are in your name.' },
      { title: 'Plain language', body: 'No jargon in quotes, contracts or updates. If something is unclear, that is our problem to fix.' },
      { title: 'Honest about limits', body: 'We never promise rankings, AI recommendations or sales figures. We promise a well-built site.' },
      { title: 'Privacy by default', body: 'No trackers on our sites, minimal forms, and we never ask for your passwords or ID documents.' },
      { title: 'Real content only', body: 'No fake reviews or stock “happy customers”. We publish only what you confirm is true.' }
    ]
  },
  toolkit: {
    title: 'How one person delivers quickly',
    body: 'We reuse a tested toolkit: one set of components for layouts, forms, WhatsApp catalogues and SEO, and a generator that sets up a new site from your details. That is how a one-person studio can deliver a Starter site in days and keep prices fixed.'
  },
  details: {
    title: 'Business details'
  }
};

export const work = {
  meta: {
    title: 'Work: be our first case study',
    description:
      'A&A Creations is a new studio, so this page shows no invented clients. See three live demo sites for fictional businesses, or be our first case study.'
  },
  hero: {
    eyebrow: 'Work',
    title: 'Be our first case study.',
    lead: "A&A Creations is new. We'd rather show you an honest empty page than invent clients, so real projects will appear here only as they launch, and only with the owner's permission."
  },
  empty: {
    title: 'What will appear here',
    items: [
      'Before and after screenshots of the real site',
      'What changed: pages, speed, contact paths, catalogue',
      "What the owner said, in their own words, if they're happy to share it"
    ],
    slots: 'Case study slot open'
  },
  demos: {
    eyebrow: 'Meanwhile',
    title: 'Three live demo sites',
    lead: 'Built with the same toolkit we use for real clients. The businesses are fictional, and each demo says so on every page.'
  },
  cta: {
    eyebrow: 'Be our first case study',
    title: 'Want your business featured here next?',
    body: 'Get a free audit and a fixed quote to get started.'
  },
  // Used instead of meta, hero and cta.eyebrow once src/content/work/ holds a published case study.
  withStudies: {
    meta: {
      title: 'Work: client projects and case studies',
      description:
        "Websites and WhatsApp catalogues A&A Creations has built for local businesses, each shared with the owner's permission, plus three live demo sites."
    },
    hero: {
      eyebrow: 'Work',
      title: 'Client projects, shared with permission.',
      lead: "Every case study here is a real project, published with the owner's written permission. Results appear only where we measured them, with how we measured them."
    },
    nextTitle: 'Your project could be next',
    ctaEyebrow: 'Your project next'
  }
};

export const demos = [
  {
    industry: 'jewellers',
    href: '/demos/jeweller/',
    title: 'Jeweller catalogue',
    body: 'Designs by category and metal, item codes, price on request and an enquiry basket that sends the list on WhatsApp.'
  },
  {
    industry: 'clinics',
    href: '/demos/clinic/',
    title: 'Clinic site',
    body: 'Doctor profiles, timings, services and WhatsApp appointment requests, with no medical details collected on the site.'
  },
  {
    industry: 'shops',
    href: '/demos/shop/',
    title: 'Shop catalogue',
    body: 'Products with prices and offers, categories and an order basket that sends items and quantities on WhatsApp.'
  }
];

export const demoLabel = 'Demo · fictional business';

export const audit = {
  meta: {
    title: 'Free website audit for your business',
    description:
      'Send us your website, Instagram or a competitor’s site. We review it for free and tell you what works, what doesn’t and what a fix would cost. No obligation.'
  },
  hero: {
    eyebrow: 'Free website audit',
    title: "Send us your website (or your competitor's).",
    lead: "We'll tell you exactly what's working, what isn't, and what it would cost to fix, before you commit to anything."
  },
  checks: {
    title: 'What we look at',
    items: [
      'How it looks and works on a phone',
      'How quickly the main pages load',
      'Whether customers can call, WhatsApp or find you in one tap',
      'Your Google Business Profile and listings',
      'Search basics: titles, descriptions, structure and business details',
      'What a rebuild would include, with a fixed price'
    ]
  },
  steps: {
    title: 'How it works',
    items: [
      { title: 'Send the link', body: 'Your website, Instagram page, or a competitor you admire.' },
      { title: 'We review it', body: business.contact.replyPromise },
      { title: 'You get the audit and a quote', body: 'Plain English, with a fixed price to fix it. No obligation, no follow-up spam.' }
    ]
  },
  form: {
    title: 'Request your free audit',
    lead: 'Business name and link are required so we know what to review.'
  },
  other: 'Prefer WhatsApp? Send the link there instead.'
};

export const contactPage = {
  meta: {
    title: 'Contact: email, phone or WhatsApp',
    description: `Contact ${business.brand.name}: email ${business.contact.email}, phone or WhatsApp ${business.contact.phoneDisplay}. ${business.contact.replyPromise}`
  },
  hero: {
    eyebrow: 'Contact',
    title: "Let's fix your website",
    lead: `Tell us about your business and what you need. ${business.contact.replyPromise}`
  },
  form: {
    title: 'Send an enquiry',
    lead: 'Ask a question, request a quote, or tell us what your estimate should cover.'
  },
  cards: {
    email: 'Email',
    phone: 'Phone',
    whatsapp: 'WhatsApp',
    hours: 'Hours',
    based: 'Based in',
    basedBody: `${business.location.city}, ${business.location.region}. Working with businesses across ${business.location.areaServed}, and abroad on request.`,
    whatsappCta: 'Start a chat'
  }
};

export const industriesPage = {
  meta: {
    title: 'Industries: websites for jewellers, clinics, shops and more',
    description:
      'Websites and WhatsApp catalogues shaped for jewellers, clinics, shops, restaurants, salons, home services, professional services and coaching classes.'
  },
  hero: {
    eyebrow: 'Industries',
    title: 'A site shaped around how your customers buy',
    lead: 'Each industry gets its own layout, catalogue labels and enquiry flow. Jewellers, clinics and shops also have a ready bundle and a live demo.'
  },
  focusTitle: 'Bundles with a live demo',
  otherTitle: 'Also built for',
  labels: {
    pains: 'Sound familiar?',
    features: 'What your site includes',
    catalogue: 'Your catalogue',
    itemLabel: 'Each item is a',
    categories: 'Example categories',
    attributes: 'Details on each item',
    priceMode: 'Prices',
    platforms: 'Where else we can list you',
    platformsNote: 'Each platform approves its own listings; we set them up properly and keep the details consistent.',
    bundle: 'Bundle',
    demo: 'See the live demo',
    startsAt: 'Starts with',
    view: 'View',
    priceModes: {
      shown: 'Shown on every item.',
      'on-request': '"Price on request" by default, or shown: your choice.',
      optional: 'Shown or hidden, item by item: your choice.'
    } as Record<string, string>
  }
};

export const thanks = {
  meta: { title: 'Thanks, we have your message', description: 'Your enquiry reached A&A Creations.' },
  title: "Thanks. We've got your message.",
  lead: business.contact.replyPromise,
  next: 'What happens next',
  steps: [
    'We read your message and look at any link you sent.',
    'We reply by email or phone/WhatsApp, whichever you gave us.',
    'If it helps, we suggest a short call to agree the scope and a fixed price.'
  ],
  urgent: 'In a hurry? Message us on WhatsApp.',
  home: 'Back to the home page'
};

export const notFound = {
  meta: { title: 'Page not found', description: 'This page does not exist.' },
  title: 'This page has moved, or never existed.',
  lead: 'The link may be old: our site was rebuilt with new addresses. Try one of these instead.'
};

export const enquiryError = {
  meta: { title: 'We could not send your message', description: 'Your enquiry was not sent.' },
  title: "We couldn't send your message.",
  lead: 'Nothing was saved. Please go back, check the form and try again. Your browser usually keeps what you typed.',
  reasons: {
    title: 'Common reasons',
    items: [
      'The consent box was not ticked (it confirms you are 18 or older and lets us reply).',
      'Neither an email nor a phone number was given, or one of them has a typo.',
      'The message contains an ID, PAN, bank or card number. Please remove it: we never need them.',
      'A required field was empty or too long (messages can be up to 2,000 characters).',
      'Too many attempts in a short time. Please wait a few minutes.',
      'Our privacy notice was updated since the page loaded. Reload the page and try again.'
    ]
  },
  back: 'Go back to the form',
  other: 'Or reach us directly:'
};
