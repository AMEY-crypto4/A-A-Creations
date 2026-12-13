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
import { FinderPage } from './finder/FinderPage.tsx';
import { AuditPage } from './audit/AuditPage.tsx';
import { AuditReportPage } from './audit/AuditReportPage.tsx';
import { AuditPrintPage } from './audit/AuditPrintPage.tsx';
import { CompliancePage } from './compliance/CompliancePage.tsx';
import { RequestDetailPage } from './compliance/RequestDetailPage.tsx';
import { BreachDetailPage } from './compliance/BreachDetailPage.tsx';
import { DocumentPrintPage } from './compliance/DocumentPrintPage.tsx';
import { ProposalsPage } from './proposals/ProposalsPage.tsx';
import { ProposalNewPage } from './proposals/ProposalNewPage.tsx';
import { ProposalDetailPage } from './proposals/ProposalDetailPage.tsx';
import { ProposalPrintPage } from './proposals/ProposalPrintPage.tsx';
import { AgreementPage } from './proposals/AgreementPage.tsx';
import { AgreementPrintPage } from './proposals/AgreementPrintPage.tsx';
import { SitesPage } from './sitegen/SitesPage.tsx';
import { SiteNewPage } from './sitegen/SiteNewPage.tsx';
import { SiteEditorPage } from './sitegen/SiteEditorPage.tsx';
import { LogoPage } from './logo/LogoPage.tsx';
import { LogoKitPage } from './logo/LogoKitPage.tsx';
import { QrPage } from './qr/QrPage.tsx';
import { TemplatesPage } from './templates/TemplatesPage.tsx';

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
  { id: 'finder', title: 'Find leads', icon: 'finder', group: 'Work', route: '/finder', component: FinderPage },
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
  {
    id: 'logo',
    title: 'Logo & brand kit',
    icon: 'logo',
    group: 'Tools',
    route: '/tools/logo',
    component: LogoPage,
    routes: [{ path: '/tools/logo/:id', component: LogoKitPage, title: 'Brand kit' }],
    description: 'Vector logos with industry colours, contrast checks and a downloadable brand kit for each client.'
  },
  { id: 'qr', title: 'QR codes', icon: 'qr', group: 'Tools', route: '/tools/qr', component: QrPage, description: 'UPI, WhatsApp, review, Wi-Fi and contact QR codes as PNG, SVG and print sheets.' },
  {
    id: 'templates',
    title: 'Message templates',
    icon: 'templates',
    group: 'Tools',
    route: '/tools/templates',
    component: TemplatesPage,
    description: 'Reusable WhatsApp and email messages with client fields filled in and consent checked.'
  },
  {
    id: 'audit',
    title: 'Website audit',
    icon: 'audit',
    group: 'Tools',
    route: '/tools/audit',
    component: AuditPage,
    routes: [
      { path: '/tools/audit/:id', component: AuditReportPage, title: 'Audit report' },
      { path: '/tools/audit/:id/print', component: AuditPrintPage, title: 'Audit print' }
    ]
  },
  {
    id: 'sitegen',
    title: 'Site generator',
    icon: 'sitegen',
    group: 'Tools',
    route: '/tools/sitegen',
    component: SitesPage,
    routes: [
      { path: '/tools/sitegen/new', component: SiteNewPage, title: 'New website' },
      { path: '/tools/sitegen/:id', component: SiteEditorPage, title: 'Website' }
    ]
  },
  {
    id: 'compliance',
    title: 'Compliance',
    icon: 'compliance',
    group: 'Tools',
    route: '/tools/compliance',
    component: CompliancePage,
    routes: [
      { path: '/tools/compliance/requests/:id', component: RequestDetailPage, title: 'Rights request' },
      { path: '/tools/compliance/breaches/:id', component: BreachDetailPage, title: 'Incident' },
      { path: '/tools/compliance/documents/:kind/print', component: DocumentPrintPage, title: 'Compliance document' }
    ]
  },
  {
    id: 'proposals',
    title: 'Proposals & agreements',
    icon: 'proposals',
    group: 'Tools',
    route: '/tools/proposals',
    component: ProposalsPage,
    routes: [
      { path: '/tools/proposals/new', component: ProposalNewPage, title: 'New proposal' },
      { path: '/tools/proposals/agreements/:id', component: AgreementPage, title: 'Agreement' },
      { path: '/tools/proposals/agreements/:id/print', component: AgreementPrintPage, title: 'Agreement print' },
      { path: '/tools/proposals/:id', component: ProposalDetailPage, title: 'Proposal' },
      { path: '/tools/proposals/:id/print', component: ProposalPrintPage, title: 'Proposal print' }
    ]
  },

  // ------------------------------------------------------------------ System
  { id: 'settings', title: 'Settings', icon: 'settings', group: 'System', route: '/settings', component: SettingsPage }
];

export const NAV_GROUPS = ['Work', 'Money', 'Business', 'Tools', 'System'] as const;
