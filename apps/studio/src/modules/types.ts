// The contract every Studio module follows. Add a module = one entry in registry.ts.
import type { ComponentType } from 'react';
import type { IconName } from '../components/Icon.tsx';

export interface PageProps {
  /** Route parameters, e.g. { id: "12" } for "/leads/:id". */
  params: Record<string, string>;
  /** Query string of the hash route, e.g. "#/quotes/new?client=5". */
  query: URLSearchParams;
  /** The full route path ("/leads/12"). */
  path: string;
}

export interface StudioRoute {
  /** Pattern with :params, e.g. "/leads/:id". More specific patterns win ("/leads/new" before "/leads/:id"). */
  path: string;
  component: ComponentType<PageProps>;
  /** Tab title until the page sets its own with useTabTitle(). */
  title: string;
}

export type NavGroup = 'Work' | 'Money' | 'Business' | 'Tools' | 'System';

export interface StudioModule {
  /** Stable id, also used for test ids (nav-<id>). */
  id: string;
  title: string;
  icon: IconName;
  group: NavGroup;
  /** Base route opened from the sidebar, e.g. "/leads". */
  route: string;
  /** Page for the base route. */
  component: ComponentType<PageProps>;
  /** Extra routes owned by this module (detail, new, print...). */
  routes?: StudioRoute[];
  /** "coming" shows a "Coming next" tag in the sidebar. */
  status?: 'ready' | 'coming';
  /** One line shown on the Coming next page and in tooltips. */
  description?: string;
}
