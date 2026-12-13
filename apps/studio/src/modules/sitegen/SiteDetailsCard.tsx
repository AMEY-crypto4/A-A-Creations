// Site name, the project it belongs to, and delete (removes the spec, history and uploaded photos).
import { useState } from 'react';
import { del, errorMessage, fieldErrors, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { Icon } from '../../components/Icon.tsx';
import { Link, SelectField, TextField, toast, useConfirm } from '../../components/ui.tsx';
import type { SiteDetail, SiteSummary } from './model.ts';

export function SiteDetailsCard({ site, projects, onSaved, onDeleted }: { site: SiteSummary; projects: SiteDetail['projects']; onSaved: (s: SiteSummary) => void; onDeleted: () => void }) {
  const [name, setName] = useState(site.name);
  const [projectId, setProjectId] = useState(site.project_id ? String(site.project_id) : '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  const changed = name !== site.name || projectId !== (site.project_id ? String(site.project_id) : '');

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      const res = await put<{ site: SiteSummary }>(`/api/sitegen/sites/${site.id}/link`, { name, project_id: projectId ? Number(projectId) : null });
      onSaved(res.site);
      toast('Website details saved.');
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete the website “${site.name}”?`,
      body: 'This deletes the site spec, its saved history and every uploaded photo on this computer. It cannot be undone. Download the zip first if you need a copy.',
      confirmLabel: 'Delete website',
      danger: true
    });
    if (!ok) return;
    try {
      await del(`/api/sitegen/sites/${site.id}`);
      toast('Website deleted.');
      onDeleted();
      navigate('/tools/sitegen', { replace: true });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <section className="card" aria-labelledby="sg-h-details">
      {dialog}
      <h2 id="sg-h-details" className="sg-card-title">Website details</h2>
      <p className="small">
        Client: <Link to={`/clients/${site.client_id}`}>{site.client_name}</Link>
      </p>
      <div className="form-grid">
        <TextField label="Website name (in Studio)" value={name} onChange={setName} maxLength={120} required error={errors.name} />
        <SelectField
          label="Project"
          value={projectId}
          onChange={setProjectId}
          options={[{ value: '', label: 'Not linked to a project' }, ...projects.map((p) => ({ value: String(p.id), label: `${p.name} (${p.status})` }))]}
          error={errors.project_id}
        />
      </div>
      <div className="actions">
        <button type="button" className="btn small primary" onClick={() => void save()} disabled={!changed || busy || !name.trim()}>
          Save details
        </button>
        <span className="spacer" />
        <button type="button" className="btn small danger" onClick={() => void remove()}>
          <Icon name="trash" /> Delete website
        </button>
      </div>
    </section>
  );
}
