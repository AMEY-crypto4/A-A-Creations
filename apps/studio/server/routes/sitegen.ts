// Site generator: one website spec per client project (@aa/sitegen ClientSiteSpec), saved with the last 20
// versions; image uploads; catalogue CSV import/export; a sandboxed live preview with a build report and a
// pre-launch checklist; and the handover zip for the client's own Netlify account. Every route needs a
// session; writes need X-Studio (app.ts) and are audit-logged with ids, counts and file names only.
import { catalogueCsvTemplate, catalogueToCsv, parseCatalogueCsv, zipSite } from '@aa/sitegen';
import { getIndustry, industries } from '@aa/core';
import type { ClientSiteSpec } from '@aa/core';
import { all, one, run, tx } from '../db.ts';
import { currentUser, rawReply } from '../router.ts';
import type { Ctx, Router } from '../router.ts';
import { badRequest, notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity } from '../util.ts';
import { loadBusiness } from '../business-file.ts';
import { getClient } from './clients.ts';
import { buildSite, handoverMarkdown, handoverMode, validate } from '../sitegen/build.ts';
import { buildChecklist } from '../sitegen/checklist.ts';
import { IMAGE_KINDS, UPLOAD_BODY_LIMIT } from '../sitegen/images.ts';
import { STYLE_IDS, paletteReport } from '../sitegen/palette.ts';
import { dropPreviews, storePreview } from '../sitegen/preview.ts';
import { createSite, getSite, getVersion, listVersions, parseSpec, saveSpec, siteIds, templateTextOf } from '../sitegen/repo.ts';
import type { SiteRow } from '../sitegen/repo.ts';
import { decodeBase64, deleteImage, listImages, pruneOrphanFolders, readImage, removeSiteFiles, saveImage } from '../sitegen/storage.ts';
import { TEMPLATES, TEMPLATE_IDS, specFromTemplate, suggestTemplate, templateText } from '../sitegen/template.ts';

const SPEC_BODY_LIMIT = 1024 * 1024;
const CSV_BODY_LIMIT = 2 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' };

function siteSummary(app: Ctx['app'], site: SiteRow) {
  const client = one<{ business_name: string }>(app.db, 'SELECT business_name FROM clients WHERE id = ?', site.client_id);
  const project = site.project_id ? one<{ id: number; name: string }>(app.db, 'SELECT id, name FROM projects WHERE id = ?', site.project_id) : null;
  return {
    id: site.id,
    client_id: site.client_id,
    client_name: client?.business_name ?? '',
    project_id: site.project_id,
    project_name: project?.name ?? null,
    name: site.name,
    template: site.template,
    version: site.version,
    created_at: site.created_at,
    updated_at: site.updated_at
  };
}

function clientPhone(app: Ctx['app'], site: SiteRow): string {
  return one<{ phone: string }>(app.db, 'SELECT phone FROM clients WHERE id = ?', site.client_id)?.phone ?? '';
}

/** Top-level spec sections that differ (for the audit log: names only, never values). */
function changedSections(before: unknown, after: unknown): string[] {
  const a = (before && typeof before === 'object' ? before : {}) as Record<string, unknown>;
  const b = (after && typeof after === 'object' ? after : {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).slice(0, 12);
}

function specObject(body: unknown): Record<string, unknown> {
  const spec = (body as Record<string, unknown> | undefined)?.spec;
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw badRequest('Send the site spec as an object.', { spec: 'Must be an object.' });
  return spec as Record<string, unknown>;
}

function zipName(spec: ClientSiteSpec, now: number): string {
  const d = new Date(now);
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${(spec.slug || 'client-site').replace(/[^a-z0-9-]/g, '')}-website-${day}.zip`;
}

export default function sitegenRoutes(r: Router): void {
  r.get('/api/sitegen/templates', () => ({
    templates: TEMPLATES,
    industries: industries.map((i) => ({ id: i.id, name: i.name })),
    imageKinds: IMAGE_KINDS
  }));

  r.get('/api/sitegen/sites', (ctx) => {
    const app = ctx.app;
    const clientId = Number(ctx.query.get('client') ?? 0);
    const rows = Number.isSafeInteger(clientId) && clientId > 0
      ? all<SiteRow>(app.db, 'SELECT * FROM sites WHERE client_id = ? ORDER BY updated_at DESC', clientId)
      : all<SiteRow>(app.db, 'SELECT * FROM sites ORDER BY updated_at DESC LIMIT 500');
    // Housekeeping: folders of sites removed with their client (database cascade) are deleted here.
    pruneOrphanFolders(app.config.dataDir, siteIds(app));
    return { sites: rows.map((s) => siteSummary(app, s)) };
  });

  r.post('/api/sitegen/sites', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse(
      {
        client_id: v.id({ required: true }),
        project_id: v.id(),
        template: v.enumOf(TEMPLATE_IDS),
        industry: v.str({ max: 40 }),
        name: v.str({ max: 120 })
      },
      ctx.body
    );
    const client = getClient(app, b.client_id as number);
    if (b.project_id) {
      const p = one<{ client_id: number }>(app.db, 'SELECT client_id FROM projects WHERE id = ?', b.project_id);
      if (!p || p.client_id !== client.id) throw notFound('That project does not belong to this client.');
    }
    const facts = client as unknown as { business_name: string; phone: string; email: string; city: string; industry: string; address?: string };
    const spec = specFromTemplate(b.template, facts, b.industry);
    const fingerprints = b.template === 'blank' ? [] : templateText(spec);
    const name = b.name || `${client.business_name} website`.slice(0, 120);
    const id = createSite(app, { clientId: client.id, projectId: b.project_id, name, template: b.template, specJson: JSON.stringify(spec), templateText: fingerprints });
    logActivity(app, { clientId: client.id, projectId: b.project_id, kind: 'website', summary: `Website started from the ${b.template} template`, refType: 'site', refId: id });
    audit(app.db, isoNow(app), { actor: me, action: 'sitegen_create', targetType: 'site', targetId: id, details: { template: b.template, kind: spec.industry } });
    return { site: siteSummary(app, getSite(app, id)), suggested: suggestTemplate(client.industry) };
  });

  r.get('/api/sitegen/sites/:id', (ctx) => {
    const app = ctx.app;
    const site = getSite(app, paramId(ctx.params.id));
    const raw = parseSpec(site.spec_json);
    const validation = validate(raw);
    return {
      site: siteSummary(app, site),
      spec: raw,
      validation: { ok: validation.ok, errors: validation.errors, warnings: validation.warnings },
      checklist: buildChecklist({ spec: validation.spec, validation, report: null, templateText: templateTextOf(site), clientPhone: clientPhone(app, site) }),
      versions: listVersions(app, site.id),
      images: listImages(app.config.dataDir, site.id),
      projects: all(app.db, 'SELECT id, name, status FROM projects WHERE client_id = ? ORDER BY id DESC', site.client_id),
      handoverMode: validation.spec ? handoverMode(validation.spec) : 'preview'
    };
  });

  r.put(
    '/api/sitegen/sites/:id',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const id = paramId(ctx.params.id);
      const raw = specObject(ctx.body);
      const b = parse({ note: v.str({ max: 80 }), expected_version: v.optNum({ min: 1, max: 1e9, integer: true }) }, ctx.body);
      const site = getSite(app, id);
      const validation = validate(raw);
      // A valid spec is stored in its normalised form; an incomplete draft is stored as sent so no work is lost.
      // Nothing is built from a draft: preview and zip validate again first.
      const stored = validation.ok ? validation.spec : raw;
      const json = JSON.stringify(stored);
      const version = saveSpec(app, id, json, b.note || 'saved', b.expected_version);
      if (version !== null) {
        audit(app.db, isoNow(app), { actor: me, action: 'sitegen_save', targetType: 'site', targetId: id, details: { version, fields: changedSections(parseSpec(site.spec_json), stored), status: validation.ok ? 'valid' : 'draft' } });
      }
      const after = getSite(app, id);
      return {
        site: siteSummary(app, after),
        spec: parseSpec(after.spec_json),
        saved: version !== null,
        validation: { ok: validation.ok, errors: validation.errors, warnings: validation.warnings },
        checklist: buildChecklist({ spec: validation.spec, validation, report: null, templateText: templateTextOf(after), clientPhone: clientPhone(app, after) }),
        versions: listVersions(app, id)
      };
    },
    { bodyLimit: SPEC_BODY_LIMIT }
  );

  r.put('/api/sitegen/sites/:id/link', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ name: v.str({ max: 120, required: true }), project_id: v.id() }, ctx.body);
    tx(app.db, () => {
      const site = getSite(app, id);
      if (b.project_id && b.project_id !== site.project_id) {
        const p = one<{ client_id: number }>(app.db, 'SELECT client_id FROM projects WHERE id = ?', b.project_id);
        if (!p || p.client_id !== site.client_id) throw notFound('That project does not belong to this client.');
        const taken = one<{ id: number }>(app.db, 'SELECT id FROM sites WHERE project_id = ? AND id <> ?', b.project_id, id);
        if (taken) throw badRequest('That project already has a website.', { project_id: 'Already linked to another website.' });
      }
      run(app.db, 'UPDATE sites SET name = ?, project_id = ?, updated_at = ? WHERE id = ?', b.name, b.project_id, isoNow(app), id);
      const fields = [b.name !== site.name ? 'name' : '', b.project_id !== site.project_id ? 'project_id' : ''].filter(Boolean);
      if (fields.length) audit(app.db, isoNow(app), { actor: me, action: 'sitegen_link', targetType: 'site', targetId: id, details: { fields } });
    });
    return { site: siteSummary(app, getSite(app, id)) };
  });

  r.delete('/api/sitegen/sites/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const site = getSite(app, id);
      run(app.db, 'DELETE FROM sites WHERE id = ?', id);
      logActivity(app, { clientId: site.client_id, projectId: site.project_id, kind: 'website', summary: `Website "${site.name}" deleted` });
      audit(app.db, isoNow(app), { actor: me, action: 'sitegen_delete', targetType: 'site', targetId: id });
    });
    removeSiteFiles(app.config.dataDir, id);
    dropPreviews(app, id);
    return { ok: true };
  });

  versionAndBuildRoutes(r);
  imageAndCsvRoutes(r);
}

// ------------------------------------------------------------------------------- versions, preview, zip

function versionAndBuildRoutes(r: Router): void {
  r.get('/api/sitegen/sites/:id/versions/:versionId', (ctx) => {
    const app = ctx.app;
    const site = getSite(app, paramId(ctx.params.id));
    const ver = getVersion(app, site.id, paramId(ctx.params.versionId));
    return { version: { id: ver.id, version: ver.version, note: ver.note, created_at: ver.created_at }, spec: parseSpec(ver.spec_json) };
  });

  r.post('/api/sitegen/sites/:id/versions/:versionId/restore', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const site = getSite(app, id);
    const ver = getVersion(app, id, paramId(ctx.params.versionId));
    const version = saveSpec(app, id, ver.spec_json, `restored v${ver.version}`, null);
    if (version !== null) audit(app.db, isoNow(app), { actor: me, action: 'sitegen_restore', targetType: 'site', targetId: id, details: { from: site.version, to: version, version: ver.version } });
    return { restored: version !== null, site: siteSummary(app, getSite(app, id)) };
  });

  r.post('/api/sitegen/sites/:id/preview', async (ctx) => {
    const app = ctx.app;
    const site = getSite(app, paramId(ctx.params.id));
    const validation = validate(parseSpec(site.spec_json));
    const base = { templateText: templateTextOf(site), clientPhone: clientPhone(app, site) };
    const plainValidation = { ok: validation.ok, errors: validation.errors, warnings: validation.warnings };
    if (!validation.spec) {
      return { url: null, report: null, validation: plainValidation, checklist: buildChecklist({ spec: null, validation, report: null, ...base }) };
    }
    const { files, report } = await buildSite(app.config.dataDir, site.id, validation.spec, 'preview', new Date(app.now()));
    const url = storePreview(app, site.id, ctx.sessionId ?? 0, files);
    return { url, version: site.version, report, validation: plainValidation, checklist: buildChecklist({ spec: validation.spec, validation, report, ...base }) };
  });

  r.get('/api/sitegen/sites/:id/zip', async (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const site = getSite(app, paramId(ctx.params.id));
    const validation = validate(parseSpec(site.spec_json));
    if (!validation.spec) throw badRequest(`Fix the ${validation.errors.length} error(s) in the site details first.`);
    const spec = validation.spec;
    const mode = handoverMode(spec);
    const now = new Date(app.now());
    const { files } = await buildSite(app.config.dataDir, site.id, spec, mode, now);
    files.push({ path: 'HANDOVER.md', content: handoverMarkdown(spec, loadBusiness(app.config.businessJsonPath), mode, now) });
    const zip = Buffer.from(zipSite(files, { mtime: now }));
    const fileName = zipName(spec, app.now());
    logActivity(app, { clientId: site.client_id, projectId: site.project_id, kind: 'website', summary: `Website zip downloaded for handover (version ${site.version}, ${mode} build)`, refType: 'site', refId: site.id });
    audit(app.db, isoNow(app), { actor: me, action: 'sitegen_zip', targetType: 'site', targetId: site.id, details: { mode, count: files.length, version: site.version, file: fileName } });
    return rawReply(zip, 'application/zip', { 'Content-Disposition': `attachment; filename="${fileName}"` });
  });
}

// ------------------------------------------------------------------------------- images, CSV, palette

function imageAndCsvRoutes(r: Router): void {
  r.get('/api/sitegen/sites/:id/images', (ctx) => {
    const site = getSite(ctx.app, paramId(ctx.params.id));
    return { images: listImages(ctx.app.config.dataDir, site.id) };
  });

  r.post(
    '/api/sitegen/sites/:id/images',
    (ctx) => {
      const me = currentUser(ctx);
      const app = ctx.app;
      const site = getSite(app, paramId(ctx.params.id));
      const b = parse({ kind: v.enumOf(IMAGE_KINDS), filename: v.str({ max: 200, required: true }) }, ctx.body);
      const bytes = decodeBase64((ctx.body as Record<string, unknown>).data);
      const saved = saveImage(app.config.dataDir, site.id, b.kind, b.filename, bytes);
      audit(app.db, isoNow(app), { actor: me, action: 'sitegen_image_upload', targetType: 'site', targetId: site.id, details: { kind: b.kind, file: saved.name, count: saved.bytes, status: saved.replaced ? 'replaced' : 'added' } });
      return { image: saved };
    },
    { bodyLimit: UPLOAD_BODY_LIMIT }
  );

  r.get('/api/sitegen/sites/:id/images/:name', (ctx) => {
    const site = getSite(ctx.app, paramId(ctx.params.id));
    const name = ctx.params.name ?? '';
    const bytes = readImage(ctx.app.config.dataDir, site.id, name);
    const ext = name.slice(name.lastIndexOf('.') + 1);
    // SVGs are shown in <img> only; the sandbox CSP stops them running anything if opened directly.
    return rawReply(bytes, IMAGE_TYPES[ext] ?? 'application/octet-stream', { 'Content-Security-Policy': "default-src 'none'; sandbox" });
  });

  r.delete('/api/sitegen/sites/:id/images/:name', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const site = getSite(app, paramId(ctx.params.id));
    const name = ctx.params.name ?? '';
    deleteImage(app.config.dataDir, site.id, name);
    audit(app.db, isoNow(app), { actor: me, action: 'sitegen_image_delete', targetType: 'site', targetId: site.id, details: { file: name } });
    return { ok: true };
  });

  r.post(
    '/api/sitegen/sites/:id/catalogue/parse',
    (ctx) => {
      const app = ctx.app;
      const site = getSite(app, paramId(ctx.params.id));
      const b = parse({ csv: v.str({ max: CSV_BODY_LIMIT, required: true, oneLine: false }) }, ctx.body);
      const { items, errors } = parseCatalogueCsv(b.csv);
      // Match image names to uploaded files regardless of case (uploads are stored in lowercase).
      const uploaded = new Map(listImages(app.config.dataDir, site.id).map((i) => [i.path.toLowerCase(), i.path]));
      const missing: string[] = [];
      for (const it of items) {
        if (!it.image) continue;
        const found = uploaded.get(it.image.toLowerCase());
        if (found) it.image = found;
        else missing.push(it.image);
      }
      return { items, errors, missingImages: [...new Set(missing)].slice(0, 50) };
    },
    { bodyLimit: CSV_BODY_LIMIT + 4096 }
  );

  r.get('/api/sitegen/sites/:id/catalogue.csv', (ctx) => {
    const site = getSite(ctx.app, paramId(ctx.params.id));
    const spec = parseSpec(site.spec_json) as Partial<ClientSiteSpec>;
    const items = Array.isArray(spec.catalogue?.items) ? spec.catalogue.items : [];
    const attrs = getIndustry(String(spec.industry ?? ''))?.catalogue.attributes ?? [];
    const csv = '\uFEFF' + catalogueToCsv(items, attrs);
    return rawReply(csv, 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="${(spec.slug || 'catalogue').replace(/[^a-z0-9-]/g, '')}-catalogue.csv"` });
  });

  r.get('/api/sitegen/csv-template', (ctx) => {
    const industry = ctx.query.get('industry') ?? '';
    if (!getIndustry(industry)) throw badRequest('Unknown industry.');
    return rawReply('\uFEFF' + catalogueCsvTemplate(industry), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="catalogue-template-${industry}.csv"` });
  });

  r.post('/api/sitegen/palette', (ctx) => {
    const b = parse(
      { primary: v.str({ max: 7, required: true }), accent: v.str({ max: 7, required: true }), style: v.enumOf(STYLE_IDS, { default: 'modern' }) },
      ctx.body
    );
    return paletteReport(b.primary, b.accent, b.style);
  });
}
