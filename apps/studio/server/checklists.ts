// Project checklist templates. Ported from the legacy projects tool (platform onboarding, ads setup, growth
// retainer) with the KYC step rewritten, plus website build, pre-launch (with the DPDP items from the brief)
// and handover. Edit the wording here; projects copy the items when a template is applied.
import type { ProjectType } from '../shared/constants.ts';

export interface ChecklistTemplate {
  id: string;
  title: string;
  /** Project types this template is suggested for. */
  suggestedFor: ProjectType[];
  items: string[];
}

export const CHECKLISTS: ChecklistTemplate[] = [
  {
    id: 'website-build',
    title: 'Website build',
    suggestedFor: ['starter_website', 'growth_website', 'custom_website', 'catalogue_site'],
    items: [
      'Kick-off: confirm scope, pages and delivery date against the accepted quote',
      'Collect content: logo, photos, services, prices, timings (client confirms every fact)',
      'Confirm the client owns the domain, or buys it in their own name',
      'Sitemap and page structure agreed',
      'Design draft shared for review (review round 1)',
      'Build pages: mobile first, then desktop',
      'Contact form, click-to-call and WhatsApp button working',
      'Google Maps, business hours and directions added',
      'SEO foundations: titles, descriptions, sitemap and business schema',
      'Images compressed and given descriptive alt text',
      'Client review round completed and changes made',
      'Run the pre-launch checklist'
    ]
  },
  {
    id: 'pre-launch',
    title: 'Pre-launch (incl. DPDP)',
    suggestedFor: ['starter_website', 'growth_website', 'custom_website', 'catalogue_site'],
    items: [
      'Privacy notice for the client\'s visitors is published on the client site and linked from every form',
      'Consent text sits next to every form: separate, unticked, specific (marketing never bundled with service)',
      'Forms collect only the fields the purpose needs (no unnecessary personal data)',
      'No ID documents, card or bank details are collected on the site',
      'Security headers set: CSP, HSTS, nosniff, Referrer-Policy, frame-ancestors none',
      'HTTPS works on every URL; http redirects to https',
      'No third-party trackers or cookies without consent; fonts self-hosted',
      'The client owns the domain and hosting accounts (logins in the client\'s name)',
      'Grievance contact for the client\'s site is published',
      'Test every form end to end on a phone and a desktop',
      'Check pages at 360 px and 1280 px: no horizontal scroll, readable text',
      'Lighthouse and accessibility check run; results shared with the client',
      'Final sign-off from the client recorded (date and channel)'
    ]
  },
  {
    id: 'handover',
    title: 'Handover',
    suggestedFor: ['starter_website', 'growth_website', 'custom_website', 'catalogue_site', 'care_plan'],
    items: [
      'Balance invoice issued and fully paid',
      'Code and content handed over (repository or zip); ownership transfers once paid in full',
      'Client has admin access to domain, hosting and Google Business Profile in their own name',
      'A&A access removed or reduced to what the care plan needs',
      'Short guide sent: how to update content, who to call',
      'Support window start and end dates confirmed in writing',
      'Client data A&A no longer needs is deleted (keep invoices as the law requires)',
      'Ask for a review or testimonial (only real words, with permission to publish)'
    ]
  },
  {
    id: 'platform-onboarding',
    title: 'Platform onboarding',
    suggestedFor: ['onboarding'],
    items: [
      'Check the business name matches the licence (for example FSSAI) before applying',
      'Client uploads licences/KYC directly to each platform; A&A never collects ID documents',
      'Finalise menu and confirm prices in writing',
      'Pricing strategy: build platform commission and fees into the listed prices',
      'Zomato: submit application',
      'Zomato: approved and live',
      'Swiggy: submit application',
      'Swiggy: approved and live',
      'Social media activation (Instagram and Facebook)',
      'Google Business Profile setup',
      'Launch configuration (discount, delivery radius, packaging)',
      'Go-live check: place test orders'
    ]
  },
  {
    id: 'ads-setup',
    title: 'Ads setup',
    suggestedFor: ['ads_setup'],
    items: [
      'Confirm ad budget and platform (Meta / Google) with the client',
      'Confirm target audience, location and goal with the client',
      'Set up Meta Business Manager / Google Ads account access (client owns the account)',
      'Install tracking (Meta Pixel / Google Tag) on the site, behind consent where needed',
      'Build the first campaign (creative, copy, targeting)',
      'Client signs off creative and copy before launch',
      'Launch campaign',
      'Confirm the campaign is spending correctly (first 48 hours)',
      'Handover: client can see and control their own budget'
    ]
  },
  {
    id: 'growth-retainer',
    title: 'Growth retainer',
    suggestedFor: ['growth_retainer', 'care_plan'],
    items: [
      'Confirm the monthly scope with the client (what is included)',
      'Set up the monthly reporting template for this client',
      'Week 1: baseline check (ratings, listing accuracy, socials)',
      'Ongoing: weekly monitoring checkpoint',
      'Month end: reconcile against the last report',
      'Month end: send the client report and next month\'s plan'
    ]
  }
];

export function getChecklist(id: string): ChecklistTemplate | undefined {
  return CHECKLISTS.find((c) => c.id === id);
}
