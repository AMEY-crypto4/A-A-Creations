// Every API route module, in one list. To add a module (wave 2): create server/routes/<name>.ts exporting a
// default function (r: Router) => void, then add one line here. Routes default to "session" access (signed in)
// and are covered automatically by the "every /api route needs a session" test.
import type { Router } from '../router.ts';
import authRoutes from './auth.ts';
import catalogRoutes from './catalog.ts';
import homeRoutes from './home.ts';
import leadRoutes from './leads.ts';
import clientRoutes from './clients.ts';
import quoteRoutes from './quotes.ts';
import invoiceRoutes from './invoices.ts';
import projectRoutes from './projects.ts';
import profileRoutes from './profile.ts';
import settingsRoutes from './settings.ts';
import outreachRoutes from './outreach.ts';
import dataRequestRoutes from './data-requests.ts';
import sitegenRoutes from './sitegen.ts';
import finderRoutes from './finder.ts';
import auditRoutes from './audits.ts';
import complianceRoutes from './compliance.ts';
import proposalRoutes from './proposals.ts';
import brandRoutes from './brand.ts';
import qrRoutes from './qr.ts';
import templateRoutes from './templates.ts';

export const routeModules: Array<(r: Router) => void> = [
  authRoutes,
  catalogRoutes,
  homeRoutes,
  leadRoutes,
  clientRoutes,
  outreachRoutes,
  quoteRoutes,
  invoiceRoutes,
  projectRoutes,
  profileRoutes,
  settingsRoutes,
  dataRequestRoutes,
  sitegenRoutes,
  finderRoutes,
  auditRoutes,
  complianceRoutes,
  proposalRoutes,
  brandRoutes,
  qrRoutes,
  templateRoutes
  // wave 2: add tool modules here (logo, qr, templates, audit, sitegen, compliance, proposals)
];

/** Routes that work without a session. Everything else needs one (see test/routes.test.ts). */
export const PUBLIC_ROUTES = ['GET /api/auth/status', 'POST /api/auth/setup/start', 'POST /api/auth/setup/finish', 'POST /api/auth/login'];

export function registerRoutes(r: Router): void {
  for (const register of routeModules) register(r);
  const publicNow = r.routes.filter((x) => x.access === 'public').map((x) => `${x.method} ${x.path}`);
  const unexpected = publicNow.filter((x) => !PUBLIC_ROUTES.includes(x));
  if (unexpected.length) throw new Error(`Unexpected public routes: ${unexpected.join(', ')}. Only setup, login and status may be public.`);
}
