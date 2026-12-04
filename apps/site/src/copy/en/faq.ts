// FAQ copy. The first seven answers are the legacy answers, near-verbatim, with the fixes from
// docs/DECISIONS.md (P-12 ownership, P-14 GST, P-21 Care Plan, P-22 paid gaps, P-27 USD rate, P-28
// no unsourced statistics). Answers are trusted HTML; interpolated data is escaped.
import { business, pricing, getAddon, getPackage, formatINR, escapeHtml as e } from '@aa/core';

const care = getAddon('care-plan');
const extraRevision = getAddon('extra-revision');
const catalogue = getAddon('whatsapp-catalogue');
const starter = getPackage('starter');
const growth = getPackage('growth');
const custom = getPackage('custom');
const deposit = pricing.terms.depositPercent;
const supportRange = `${starter?.supportDays ?? 7} to ${custom?.supportDays ?? 60} days`;

export interface FaqItem {
  id: string;
  q: string;
  /** Trusted HTML (our own copy). */
  a: string;
}

export const faq = {
  meta: {
    title: 'FAQ: ownership, payments, hosting, refunds and data',
    description:
      'Straight answers to what business owners ask before hiring A&A Creations: who owns the site, payment terms, hosting and domains, refunds, delays and data handling.'
  },
  hero: {
    eyebrow: 'FAQ',
    title: 'Frequently asked questions',
    lead: 'Everything business owners usually ask before saying yes.'
  },
  groups: [
    {
      title: 'Ownership & accounts',
      items: [
        {
          id: 'ownership',
          q: 'Do I own the website once it’s built?',
          a: `<p>Yes. You own the code and content we make for you once paid in full. Third-party assets (such as stock photos, fonts or plugins) stay under their own licences, and we tell you which ones we used. You can host the site anywhere and move it to another developer at any time. We don't lock you into our platform.</p>`
        },
        {
          id: 'accounts',
          q: 'Who owns the domain and hosting accounts?',
          a: `<p>You do. Domains and hosting accounts are set up in your name, with your email as the owner, and you keep the login. If you want us to manage something, add us as a user on that account instead of sharing your password. We never need your passwords.</p>`
        },
        {
          id: 'hosting',
          q: 'Do you handle hosting and domains?',
          a: `<p>We help you buy and connect a domain at no extra charge for our time; you pay the registrar for the domain itself. Our sites are lightweight, so many of them run on a free hosting plan in your own account. If your site needs paid hosting, you pay the provider directly. With a Care Plan${care ? ` (${e(formatINR(care.price))}/month)` : ''}, we manage hosting for you.</p>`
        }
      ]
    },
    {
      title: 'Prices & payments',
      items: [
        {
          id: 'payment',
          q: 'What’s your payment structure?',
          a: `<p>${deposit}% deposit to begin work, ${100 - deposit}% due before final files and domain handover. You get a clear written quote and invoice for both, in INR, with no surprise line items. ${e(pricing.gstNote)}</p>`
        },
        {
          id: 'cheaper',
          q: 'How can you charge less than a big agency?',
          a: `<p>We're a one-person studio with low overheads. We reuse a proven build process and tested components instead of starting from zero each time, and we focus on local businesses that need a fast, right-sized site rather than a large custom project.</p>`
        },
        {
          id: 'refunds',
          q: 'What if I cancel? Do you give refunds?',
          a: `<p>If you cancel before any design or development work has started, we refund your deposit in full, less any payment gateway fees already charged. Once work has started, the deposit covers time already committed and is not refundable; if you cancel mid-project, we invoice only for work done beyond the deposit, pro rata. After delivery and final payment the project is complete; post-launch issues are covered by your free support window. The full rules are in our <a href="/terms/#refunds">Terms</a>.</p>`
        },
        {
          id: 'international',
          q: 'Do you work with businesses outside India?',
          a: `<p>Yes. We're based in India and quote in INR, but we're happy to work with clients abroad. Ask for a USD quote and we'll confirm one for your project. USD figures on this site use one reference rate (${e(formatINR(pricing.usd.inrPerUsd))} per US$1) and are approximate.</p>`
        }
      ]
    },
    {
      title: 'The build',
      items: [
        {
          id: 'timeline',
          q: 'How long does it take?',
          a: `<p>Typical delivery: Starter ${e(starter?.deliveryText ?? '')}, Growth ${e(growth?.deliveryText ?? '')}, Custom ${e(custom?.deliveryText ?? '')}. The clock starts when we have your deposit and your content (photos, text, logo). Rush delivery is available as an add-on.</p>`
        },
        {
          id: 'delays',
          q: 'What happens if the project is delayed?',
          a: `<p>Delivery times assume we get your content and feedback on time. If something on our side runs late, we tell you as early as we can, with a new date. If material from your side arrives late, the timeline moves by the same amount. If a project is paused for a long time while we wait, we agree a new start date together when you're ready.</p>`
        },
        {
          id: 'need',
          q: 'What do you need from me to get started?',
          a: `<p>Your logo (if you have one), a few photos, your business details (hours, services, contact info) and any existing site or Instagram we can look at. If some of these are missing, we can help fill the gaps with paid add-ons such as copywriting or a logo.</p>`
        },
        {
          id: 'changes',
          q: 'What if I need changes after launch?',
          a: `<p>Every package includes a free support window after launch (${supportRange} depending on the package) for fixes and small tweaks. After that you can pay per request (quoted before we start) or join the Care Plan${care ? ` at ${e(formatINR(care.price))}/month` : ''}: ${e(care?.description ?? '')}</p><p>Before launch, each package includes a set number of revision rounds; extra rounds are ${e(formatINR(extraRevision?.price ?? 0))} each.</p>`
        },
        {
          id: 'catalogue',
          q: 'What is a WhatsApp catalogue?',
          a: `<p>A section of your website that lists your products or designs, each with a code. Customers add the ones they like to an enquiry basket and send you the whole list on WhatsApp in one message. No payment gateway, no customer accounts. It's ${e(formatINR(catalogue?.price ?? 0))} on top of Starter or Growth and included in Custom. See the <a href="/demos/jeweller/">jeweller demo</a> (a fictional business).</p>`
        },
        {
          id: 'guarantee',
          q: 'Can you guarantee more customers or a top Google ranking?',
          a: `<p>No, and you should be wary of anyone who does. Search rankings and AI recommendations are controlled by Google and other companies. We build the foundations properly (fast pages, clear structure, correct business information) and we're honest about what that can and can't do.</p>`
        }
      ]
    },
    {
      title: 'Data & privacy',
      items: [
        {
          id: 'data',
          q: 'How do you handle my data?',
          a: `<p>When you contact us we collect only what we need to reply: your name, phone or email, business name, website or Instagram link and your message. We don't use analytics, advertising trackers or cookies on this site. We never ask for Aadhaar, PAN, bank or card numbers. Details, retention periods and your rights are in our <a href="/privacy/">Privacy Notice</a>.</p>`
        },
        {
          id: 'customers-data',
          q: 'Who is responsible for my customers’ data on the site you build?',
          a: `<p>You are: your business decides why and how your customers' data is used, so under India's data protection law you are the Data Fiduciary. Where we host or can access that data for you (for example form submissions), we act as your Data Processor and follow only your instructions. We give you a plain-language privacy notice and consent text for your site, and we design forms to collect as little as possible. Clinic sites never ask for medical details on a web form.</p>`
        }
      ]
    }
  ] as Array<{ title: string; items: FaqItem[] }>,
  still: {
    title: 'Still have a question?',
    body: `Send it over. ${business.contact.replyPromise}`,
    cta: 'Contact us'
  }
};
