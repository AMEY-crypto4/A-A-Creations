// Pricing page copy. Every number on the page is rendered from content/pricing.json.
import { getAddon, formatINR } from '@aa/core';

const food = getAddon('food-platforms');

export const pricingCopy = {
  meta: {
    title: 'Pricing: website packages, add-ons and a quote builder',
    description:
      'Fixed website prices in INR: Starter, Growth and Custom packages, every add-on with its unit, industry bundles and a quote builder. Prices exclude GST.'
  },
  hero: {
    eyebrow: 'Pricing',
    title: 'Pay for what your business actually needs',
    lead: 'Every site is quoted around the features you pick. Prices are in INR, with an approximate USD view for clients abroad.'
  },
  currency: {
    label: 'Show prices in',
    inr: 'INR ₹',
    usd: 'USD $'
  },
  packages: {
    eyebrow: 'Packages',
    title: 'Fixed price, agreed before we start',
    lead: 'These are starting points, not rigid boxes. Add only what you need.'
  },
  notIncluded: 'Not included in any package',
  compare: {
    eyebrow: 'Side by side',
    title: 'Compare what is included',
    glance: 'At a glance',
    highlight: 'Highlight a package',
    tableCaption: 'Feature comparison of the Starter, Growth and Custom packages',
    yes: 'Included',
    no: 'Not included',
    addon: 'Add-on',
    revisions: 'Revision rounds',
    support: 'Days of free support',
    scroll: 'Scroll sideways to see all packages'
  },
  addons: {
    eyebrow: 'À la carte',
    title: 'Add-ons, every one with its price and unit',
    included: 'Included in',
    foodNote: food
      ? `Restaurant onboarding scope varies (menu size, number of outlets), so ${formatINR(food.price)} is a starting point, confirmed after a quick look at your situation.`
      : ''
  },
  bundles: {
    eyebrow: 'Industry bundles',
    title: 'Ready-made bundles, a little cheaper than the parts',
    parts: 'What is in it',
    partsTotal: 'Parts bought separately',
    save: 'You save',
    demo: 'See the live demo',
    industry: 'Built for'
  },
  estimator: {
    eyebrow: 'Build your quote',
    title: 'Get an estimate in under a minute',
    lead: 'Pick a package and the extras you want. This gives you an estimate, not a binding price: we confirm the final quote in writing after a free call.',
    step1: 'Your website',
    step2: 'Add-ons',
    none: 'No website, services only',
    qty: 'How many?',
    included: 'Included in your package',
    unavailable: 'Not offered with this choice',
    summary: 'Your estimate',
    oneTime: 'One-time',
    monthly: 'Monthly',
    total: 'Estimated one-time total',
    monthlyTotal: 'Plus monthly',
    from: 'Starting price: the final figure depends on scope.',
    empty: 'Pick a package or an add-on to start.',
    disclaimer: 'Estimate only. Not a quote or an offer. Prices exclude GST.',
    send: 'Send this as an enquiry',
    whatsapp: 'Send on WhatsApp',
    reset: 'Start again',
    noscript: 'The quote builder needs JavaScript. Every price is listed above, or just tell us what you need and we will quote it.',
    messageHead: 'Quote request (estimate from your website, not binding):',
    messageTotal: 'Estimated one-time total',
    messageMonthly: 'Plus monthly',
    messageFrom: '(starting price)',
    messageGst: 'Prices exclude GST.'
  },
  guarantees: {
    eyebrow: 'Why it is safe to try us',
    title: 'No agency-sized risk',
    items: [
      { title: 'Price agreed before we start', body: "You approve the exact scope and price up front, in writing. What's quoted is what's billed; GST, if it applies, is shown on the quote." },
      { title: 'You own what we make, on completion', body: 'You own the code and content we make for you once paid in full. Third-party assets stay under their own licences.' },
      { title: 'Review rounds built in', body: 'Every package includes review rounds before launch, plus a free support window afterwards.' }
    ]
  },
  cta: {
    title: 'Not sure which package fits?',
    body: "Send us your details and we'll recommend one. Free, no obligation."
  }
};
