// State and actions for the site editor: the working spec, save with optimistic concurrency (expected_version),
// preview builds and the zip download. Saved drafts may be invalid; preview and zip need a valid saved spec.
import { useCallback, useEffect, useState } from 'react';
import { ApiError, download, errorMessage, post, put } from '../../api.ts';
import { useApi, useSeed, useTab } from '../../hooks.ts';
import { toast } from '../../components/ui.tsx';
import type { CheckItem, ImageInfo, PreviewResult, SiteDetail, SiteSummary, Spec, Validation, VersionInfo } from './model.ts';

interface SaveResult {
  site: SiteSummary;
  spec: Spec;
  saved: boolean;
  validation: Validation;
  checklist: CheckItem[];
  versions: VersionInfo[];
}

export function useSiteEditor(id: string) {
  const tab = useTab();
  const state = useApi<SiteDetail>(`/api/sitegen/sites/${id}`, { live: false });
  const [spec, setSpecState] = useState<Spec | null>(null);
  const [site, setSite] = useState<SiteSummary | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [checklist, setChecklist] = useState<CheckItem[]>([]);
  const [versions, setVersions] = useState<VersionInfo[]>([]);
  const [images, setImages] = useState<ImageInfo[]>([]);
  const [dirty, setDirtyState] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [building, setBuilding] = useState(false);
  const [conflict, setConflict] = useState(false);

  useSeed(state.data, state.data, (d) => {
    setSpecState(d.spec);
    setSite(d.site);
    setValidation(d.validation);
    setChecklist(d.checklist);
    setVersions(d.versions);
    setImages(d.images);
    setDirtyState(false);
    setConflict(false);
  });

  const setDirty = useCallback(
    (v: boolean) => {
      setDirtyState(v);
      tab.setDirty(v);
    },
    [tab.setDirty]
  );
  useEffect(() => () => tab.setDirty(false), [tab.setDirty]);

  const setSpec = (s: Spec) => {
    setSpecState(s);
    setDirty(true);
  };

  /** Adds uploaded images to the list (replacing same names) or removes one. */
  const onImages = (added: ImageInfo[], removed?: string) =>
    setImages((list) => [...list.filter((i) => i.name !== removed && !added.some((a) => a.name === i.name)), ...added].sort((a, b) => a.name.localeCompare(b.name)));

  const save = async (note = 'saved'): Promise<boolean> => {
    if (!spec || !site) return false;
    setSaving(true);
    try {
      const res = await put<SaveResult>(`/api/sitegen/sites/${site.id}`, { spec, note, expected_version: site.version });
      setSite(res.site);
      setSpecState(res.spec);
      setValidation(res.validation);
      setChecklist(res.checklist);
      setVersions(res.versions);
      setDirty(false);
      toast(res.saved ? (res.validation.ok ? `Saved as version ${res.site.version}.` : `Draft saved (version ${res.site.version}). Fix the errors before building.`) : 'No changes to save.');
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setConflict(true);
      toast(errorMessage(err), 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const buildPreview = async () => {
    if (!site) return;
    if (dirty && !(await save())) return;
    setBuilding(true);
    try {
      const res = await post<PreviewResult>(`/api/sitegen/sites/${site.id}/preview`);
      setPreview(res);
      setValidation(res.validation);
      setChecklist(res.checklist);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBuilding(false);
    }
  };

  const downloadZip = async () => {
    if (!site || !spec) return;
    if (dirty && !(await save())) return;
    try {
      await download('GET', `/api/sitegen/sites/${site.id}/zip`, undefined, `${spec.slug || 'website'}.zip`);
      toast('Zip downloaded with HANDOVER.md inside.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return { state, spec, site, setSite, validation, checklist, versions, images, dirty, saving, preview, building, conflict, setSpec, onImages, save, buildPreview, downloadZip };
}
