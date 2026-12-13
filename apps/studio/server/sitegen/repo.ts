// Site rows and their version history (last 20 saves per site). All SQL uses bound parameters.
import { all, one, run, tx } from '../db.ts';
import type { AppContext } from '../router.ts';
import { conflict, notFound, tooLarge } from '../errors.ts';
import { isoNow } from '../util.ts';
import type { TemplateId } from './template.ts';
import { pruneOrphanFolders } from './storage.ts';

export const MAX_VERSIONS = 20;
/** Largest stored spec (JSON characters). 1000 catalogue items fit comfortably. */
export const MAX_SPEC_CHARS = 900_000;

export interface SiteRow {
  id: number;
  client_id: number;
  project_id: number | null;
  name: string;
  template: TemplateId;
  spec_json: string;
  template_text: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface VersionInfo {
  id: number;
  version: number;
  note: string;
  created_at: string;
  bytes: number;
}

export function getSite(app: AppContext, id: number): SiteRow {
  const s = one<SiteRow>(app.db, 'SELECT * FROM sites WHERE id = ?', id);
  if (!s) throw notFound('Site not found.');
  return s;
}

export function parseSpec(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return {};
  }
}

export function templateTextOf(site: SiteRow): string[] {
  const v = parseSpec(site.template_text);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function listVersions(app: AppContext, siteId: number): VersionInfo[] {
  return all<VersionInfo>(
    app.db,
    'SELECT id, version, note, created_at, LENGTH(spec_json) AS bytes FROM site_versions WHERE site_id = ? ORDER BY version DESC',
    siteId
  );
}

export function checkSpecSize(json: string): void {
  if (json.length > MAX_SPEC_CHARS) throw tooLarge('This site spec is too large to save (max about 900 KB).');
}

export function createSite(
  app: AppContext,
  data: { clientId: number; projectId: number | null; name: string; template: TemplateId; specJson: string; templateText: string[] }
): number {
  checkSpecSize(data.specJson);
  return tx(app.db, () => {
    if (data.projectId) {
      const taken = one<{ id: number }>(app.db, 'SELECT id FROM sites WHERE project_id = ?', data.projectId);
      if (taken) throw conflict('This project already has a website. Open it from the Site generator list.');
    }
    const now = isoNow(app);
    const id = run(
      app.db,
      'INSERT INTO sites (client_id, project_id, name, template, spec_json, template_text, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
      data.clientId,
      data.projectId,
      data.name,
      data.template,
      data.specJson,
      JSON.stringify(data.templateText),
      now,
      now
    ).lastInsertRowid;
    run(app.db, 'INSERT INTO site_versions (site_id, version, spec_json, note, created_at) VALUES (?, 1, ?, ?, ?)', id, data.specJson, 'created', now);
    return id;
  });
}

/**
 * Stores a new version when the spec changed. expectedVersion guards against two tabs overwriting each
 * other (409). Keeps the newest MAX_VERSIONS versions. Returns the new version, or null when unchanged.
 */
export function saveSpec(app: AppContext, siteId: number, specJson: string, note: string, expectedVersion: number | null): number | null {
  checkSpecSize(specJson);
  return tx(app.db, () => {
    const site = getSite(app, siteId);
    if (expectedVersion !== null && expectedVersion !== site.version) {
      throw conflict(`This site was saved elsewhere (now version ${site.version}). Reload it before saving again.`);
    }
    if (site.spec_json === specJson) return null;
    const version = site.version + 1;
    const now = isoNow(app);
    run(app.db, 'UPDATE sites SET spec_json = ?, version = ?, updated_at = ? WHERE id = ?', specJson, version, now, siteId);
    run(app.db, 'INSERT INTO site_versions (site_id, version, spec_json, note, created_at) VALUES (?, ?, ?, ?, ?)', siteId, version, specJson, note.slice(0, 80), now);
    run(app.db, 'DELETE FROM site_versions WHERE site_id = ? AND version <= ?', siteId, version - MAX_VERSIONS);
    return version;
  });
}

export function getVersion(app: AppContext, siteId: number, versionId: number): { id: number; version: number; spec_json: string; note: string; created_at: string } {
  const v = one<{ id: number; version: number; spec_json: string; note: string; created_at: string }>(
    app.db,
    'SELECT id, version, spec_json, note, created_at FROM site_versions WHERE id = ? AND site_id = ?',
    versionId,
    siteId
  );
  if (!v) throw notFound('Version not found.');
  return v;
}

export function siteIds(app: AppContext): Set<number> {
  return new Set(all<{ id: number }>(app.db, 'SELECT id FROM sites').map((r) => r.id));
}

/**
 * Removes photo folders of sites that no longer exist. Call it after a transaction that deleted
 * sites or clients commits, so photos go at the same time as the rows. A file error is not fatal
 * (the rows are already gone, and the next Websites list visit tries again).
 */
export function pruneSitePhotos(app: AppContext): void {
  try {
    pruneOrphanFolders(app.config.dataDir, siteIds(app));
  } catch {
    // retried on the next visit to the Websites list
  }
}
