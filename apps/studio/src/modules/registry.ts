// Every Studio module in one list: sidebar entry, routes and page components. To add a module (wave 2):
// write src/modules/<id>/<Page>.tsx, then add (or replace the "coming" placeholder with) one entry here.
import type { StudioModule } from './types.ts';
import { HomePage } from './home/HomePage.tsx';
import { LeadsPage } from './leads/LeadsPage.tsx';
import { LeadDetailPage, LeadNewPage } from './leads/LeadDetailPage.tsx';
import { LeadImportPage } from './leads/LeadImportPage.tsx';
import { ClientsPage } from './clients/ClientsPage.tsx';
import { ClientDetailPage, ClientNewPage } from './clients/ClientDetailPage.tsx';
import { PipelinePage } from './clients/PipelinePage.tsx';
import { ProjectsPage } from './projects/ProjectsPage.tsx';
import { ProjectDetailPage, ProjectNewPage } from './projects/ProjectDetailPage.tsx';
import { QuotesPage } from './quotes/QuotesPage.tsx';
import { QuoteDetailPage, QuoteNewPage } from './quotes/QuoteDetailPage.tsx';
import { InvoicesPage } from './invoices/InvoicesPage.tsx';
import { InvoiceDetailPage, InvoiceNewPage } from './invoices/InvoiceDetailPage.tsx';
import { InvoicePrintPage, QuotePrintPage } from './print/PrintPage.tsx';
import { ProfilePage } from './profile/ProfilePage.tsx';
import { PricingPage } from './profile/PricingPage.tsx';
import { SettingsPage } from './settings/SettingsPage.tsx';
import { comingNext } from './coming/ComingNext.tsx';

export const modules: StudioModule[] = [
  // ------------------------------------------------------------------ Work
  { id: 'home', title: 'Home', icon: 'home', group: 'Work', route: '/', component: HomePage },
  {
    id: 'leads',
    title: 'Leads',
    icon: 'leads',
    group: 'Work',
    route: '/leads',
    component: LeadsPage,
    routes: [
      { path: '/leads/new', component: LeadNewPage, title: 'New lead' },
      { path: '/leads/import', component: LeadImportPage, title: 'Import leads' },
      { path: '/leads/:id', component: LeadDetailPage, title: 'Lead' }
    ]
  },
  {
    id: 'clients',
    title: 'Clients',
    icon: 'clients',
    group: 'Work',
    route: '/clients',
    component: ClientsPage,
    routes: [
      { path: '/clients/new', component: ClientNewPage, title: 'New client' },
      { path: '/clients/:id', component: ClientDetailPage, title: 'Client' }
    ]
  },
  { id: 'pipeline', title: 'Pipeline', icon: 'pipeline', group: 'Work', route: '/pipeline', component: PipelinePage },
  {
    id: 'projects',
    title: 'Projects',
    icon: 'projects',
    group: 'Work',
    route: '/projects',
    component: ProjectsPage,
    routes: [
      { path: '/projects/new', component: ProjectNewPage, title: 'New project' },
      { path: '/projects/:id', component: ProjectDetailPage, title: 'Project' }
    ]
  },

  // ------------------------------------------------------------------ Money
  {
    id: 'quotes',
    title: 'Quotes',
    icon: 'quotes',
    group: 'Money',
    route: '/quotes',
    component: QuotesPage,
    routes: [
      { path: '/quotes/new', component: QuoteNewPage, title: 'New quote' },
      { path: '/quotes/:id', component: QuoteDetailPage, title: 'Quote' },
      { path: '/quotes/:id/print', component: QuotePrintPage, title: 'Quote print' }
    ]
  },
  {
    id: 'invoices',
    title: 'Invoices',
    icon: 'invoices',
    group: 'Money',
    route: '/invoices',
    component: InvoicesPage,
    routes: [
      { path: '/invoices/new', component: InvoiceNewPage, title: 'New invoice' },
      { path: '/invoices/:id', component: InvoiceDetailPage, title: 'Invoice' },
      { path: '/invoices/:id/print', component: InvoicePrintPage, title: 'Invoice print' }
    ]
  },

  // ------------------------------------------------------------------ Business
  { id: 'profile', title: 'Business profile', icon: 'profile', group: 'Business', route: '/profile', component: ProfilePage },
  { id: 'pricing', title: 'Price list & margins', icon: 'pricing', group: 'Business', route: '/pricing', component: PricingPage },

  // ------------------------------------------------------------------ Tools (wave 2 replaces these placeholders)
  comingNext({
    id: 'logo',
    title: 'Logo & brand kit',
    icon: 'logo',
    route: '/tools/logo',
    description: 'Simple wordmark logos, colour palettes and a downloadable brand kit for each client.'
  }),
  comingNext({ id: 'qr', title: 'QR codes', icon: 'qr', route: '/tools/qr', description: 'QR codes for menus, reviews, WhatsApp and UPI, as print-ready PNG and SVG.' }),
  comingNext({
    id: 'templates',
    title: 'Message templates',
    icon: 'templates',
    route: '/tools/templates',
    description: 'Reusable WhatsApp and email messages with client fields filled in.'
  }),
  comingNext({
    id: 'audit',
    title: 'Website audit',
    icon: 'audit',
    route: '/tools/audit',
    description: 'Free website audits and a Google Places finder for local businesses (needs GOOGLE_PLACES_API_KEY).'
  }),
  comingNext({ id: 'sitegen', title: 'Site generator', icon: 'sitegen', route: '/tools/sitegen', description: 'Build client sites from a spec with @aa/sitegen and preview them.' }),
  comingNext({
    id: 'compliance',
    title: 'Compliance',
    icon: 'compliance',
    route: '/tools/compliance',
    description: 'DPDP consent records, data requests and retention reminders in one place.'
  }),
  comingNext({
    id: 'proposals',
    title: 'Proposals & agreements',
    icon: 'proposals',
    route: '/tools/proposals',
    description: 'Proposals from accepted quotes and simple service agreements to print or sign.'
  }),

  // ------------------------------------------------------------------ System
  { id: 'settings', title: 'Settings', icon: 'settings', group: 'System', route: '/settings', component: SettingsPage }
];

export const NAV_GROUPS = ['Work', 'Money', 'Business', 'Tools', 'System'] as const;
