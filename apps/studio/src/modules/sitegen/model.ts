// Types and small helpers shared by the site generator pages. The spec is @aa/core's ClientSiteSpec; a saved
// draft may be incomplete, so every nested part is treated as optional here.
import type { CatalogueItem, ClientSiteSpec } from '@aa/core';

export type Spec = ClientSiteSpec;
export type Item = CatalogueItem;

export interface SiteSummary {
  id: number;
  client_id: number;
  client_name: string;
  project_id: number | null;
  project_name: string | null;
  name: string;
  template: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Validation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface CheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'todo';
  detail: string;
}

export interface VersionInfo {
  id: number;
  version: number;
  note: string;
  created_at: string;
  bytes: number;
}

export interface ImageInfo {
  name: string;
  path: string;
  bytes: number;
  type: 'jpg' | 'png' | 'webp' | 'svg';
}

export interface BuildReport {
  mode: 'preview' | 'production';
  pages: Array<{ path: string; title: string; bytes: number }>;
  files: Array<{ path: string; bytes: number }>;
  fileCount: number;
  totalBytes: number;
  homeBytes: number;
  images: Array<{ path: string; bytes: number }>;
  warnings: string[];
}

export interface SiteDetail {
  site: SiteSummary;
  spec: Spec;
  validation: Validation;
  checklist: CheckItem[];
  versions: VersionInfo[];
  images: ImageInfo[];
  projects: Array<{ id: number; name: string; status: string }>;
  handoverMode: 'preview' | 'production';
}

export interface PreviewResult {
  url: string | null;
  report: BuildReport | null;
  validation: Validation;
  checklist: CheckItem[];
}

/** First validation message for a spec path, e.g. "business.whatsapp" (also matches "business.whatsapp ..."). */
export function errorAt(v: Validation | null, prefix: string): string | undefined {
  if (!v) return undefined;
  const hit = v.errors.find((e) => e === prefix || e.startsWith(`${prefix} `) || e.startsWith(`${prefix}.`) || e.startsWith(`${prefix}[`));
  return hit ? hit.slice(prefix.length).replace(/^[.\s]+/, '') || 'Check this field.' : undefined;
}

/** Every message under a prefix (for list sections). */
export function errorsUnder(v: Validation | null, prefix: string): string[] {
  return v ? v.errors.filter((e) => e.startsWith(prefix)) : [];
}

export function kb(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Image URL for thumbnails inside Studio (session cookie, same origin). */
export function imageUrl(siteId: number, specPath: string | undefined): string {
  const name = (specPath ?? '').replace(/^images\//, '');
  return name ? `/api/sitegen/sites/${siteId}/images/${encodeURIComponent(name)}` : '';
}

/** Reads a File as base64 (without the data: prefix). */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });
}

export const MAX_UPLOAD = 5 * 1024 * 1024;
