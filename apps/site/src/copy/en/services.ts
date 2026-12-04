// Services page copy. Feature taxonomy from the legacy features page (KEEP #9), with the unsourced
// numbers and outcome promises removed (docs/DECISIONS.md P-2, P-8, P-10, P-28).
export const services = {
  meta: {
    title: 'Services: websites, WhatsApp catalogues and listings',
    description:
      'What every A&A Creations website includes as standard, how our WhatsApp catalogue works, and the listing and growth services around it.'
  },
  hero: {
    eyebrow: 'Services',
    title: 'Everything we do, mapped out',
    lead: 'Websites, WhatsApp catalogues and the listings around them. This is the standard on every build; extras are priced openly on the pricing page.'
  },
  standard: {
    eyebrow: 'Standard on every build',
    title: 'The fundamentals, included',
    groups: [
      {
        title: 'Design & experience',
        items: [
          { title: 'Mobile-first, always', body: 'Designed for the phone screen first, then scaled up, not the other way round.' },
          { title: 'Designed around your business', body: 'Your content, your photos and your customers decide the layout, not a generic drag-and-drop theme.' },
          { title: 'Accessibility basics', body: 'Readable contrast, visible focus states, labelled forms and sensible headings, so more people can use your site.' }
        ]
      },
      {
        title: 'Performance & technical foundation',
        items: [
          { title: 'Built for fast loading', body: 'Optimised images, no heavy page builder and no third-party trackers slowing things down.' },
          { title: 'HTTPS and security basics', body: 'HTTPS by default, security headers and spam protection on forms: the hygiene most old sites are missing.' },
          { title: 'Clean, portable code', body: 'No lock-in to a proprietary builder. Once paid in full, the code is yours to host anywhere.' }
        ]
      },
      {
        title: 'Growth & visibility',
        items: [
          { title: 'SEO foundations', body: 'Proper titles, descriptions, a sitemap and business schema so search engines can read your site.' },
          { title: 'WhatsApp click-to-chat', body: 'A one-tap button that opens a chat with you, with a pre-written first message. Many customers prefer it to a call.' },
          { title: 'Contact paths that work', body: 'An enquiry form, click-to-call, your Google Map and opening hours, on every screen size.' }
        ]
      }
    ]
  },
  catalogue: {
    eyebrow: 'Our speciality',
    title: 'The WhatsApp catalogue',
    lead: 'A full online store is often too much. A catalogue site shows everything you sell and turns browsing into a ready-made WhatsApp enquiry.',
    steps: [
      { title: 'Customers browse', body: 'By category, metal, size or price, with a clear code on every item.' },
      { title: 'They build a basket', body: 'They tap "Add to enquiry" on the pieces they like. No account, no payment.' },
      { title: 'One message to you', body: 'One tap sends you the full list on WhatsApp, with item codes and quantities.' },
      { title: 'You update it easily', body: 'Send us a simple spreadsheet of items and photos; we publish it.' }
    ],
    demoLead: 'Try it on a demo (fictional businesses):'
  },
  packages: {
    eyebrow: 'Packages',
    title: 'Three starting points',
    lead: 'Pick a package, then add only what you need.'
  },
  beyond: {
    eyebrow: 'Not just websites',
    title: 'Get found where your customers already look',
    lead: 'Not ready for a full website? These work on their own, and each platform approves its own listings.'
  },
  growth: {
    eyebrow: 'Beyond the launch',
    title: 'Already online? Grow from it',
    lead: 'For businesses that already have a website or listing and want more enquiries from it.'
  }
};
