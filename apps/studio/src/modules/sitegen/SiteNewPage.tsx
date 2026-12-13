// New website: pick the client (prefilled from ?client=), an optional project and a starting template.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi, useTab } from '../../hooks.ts';
import { errorMessage, fieldErrors, post } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { navigate } from '../../nav.ts';
import { ErrorNotice, Link, Loading, Notice, PageHeader, SelectField, TextField, toast } from '../../components/ui.tsx';
import type { Client } from '../../types.ts';
import type { PageProps } from '../types.ts';
import type { SiteSummary } from './model.ts';
import './sitegen.css';

interface Templates {
  templates: Array<{ id: string; industry: string; title: string; description: string }>;
  industries: Array<{ id: string; name: string }>;
}

function suggest(industry: string): string {
  return industry === 'jewellers' ? 'jeweller' : industry === 'clinics' ? 'clinic' : industry === 'shops' ? 'shop' : 'blank';
}

export function SiteNewPage({ query }: PageProps) {
  const tab = useTab();
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false });
  const tpl = useApi<Templates>('/api/sitegen/templates', { live: false });
  const [clientId, setClientId] = useState(query.get('client') ?? '');
  const [projectId, setProjectId] = useState(query.get('project') ?? '');
  const [template, setTemplate] = useState<string | null>(null);
  const [industry, setIndustry] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const projects = useApi<{ projects: Array<{ id: number; name: string }> }>(clientId ? `/api/projects?client_id=${encodeURIComponent(clientId)}` : null, { live: false });

  if ((clients.loading && !clients.data) || !tpl.data) return <div className="page"><Loading /></div>;
  const list = clients.data?.clients ?? [];
  const client = list.find((c) => String(c.id) === clientId);
  const chosen = template ?? suggest(client?.industry ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await post<{ site: SiteSummary }>('/api/sitegen/sites', {
        client_id: Number(clientId) || null,
        project_id: Number(projectId) || null,
        template: chosen,
        industry: chosen === 'blank' ? industry || client?.industry || '' : '',
        name
      });
      toast('Website created.');
      navigate(`/tools/sitegen/${res.site.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Site generator" title="New website" subtitle="The client's name, phone, WhatsApp, email and city are copied in. Demo content (people, reviews, claims) never is." />
      {!list.length ? (
        <Notice tone="warn" title="Add a client first">
          Websites belong to a client. <Link to="/clients/new">Add a client</Link>.
        </Notice>
      ) : null}
      <form className="card" onSubmit={submit} noValidate aria-label="New website">
        <div className="form-grid">
          <SelectField
            label="Client"
            value={clientId}
            onChange={(v) => {
              setClientId(v);
              setProjectId('');
              setTemplate(null);
            }}
            placeholder="Choose a client…"
            options={list.map((c) => ({ value: String(c.id), label: c.city ? `${c.business_name} (${c.city})` : c.business_name }))}
            error={errors.client_id}
            required
          />
          <SelectField
            label="Project"
            value={projectId}
            onChange={setProjectId}
            placeholder={clientId ? 'Not linked yet' : 'Choose a client first'}
            options={(projects.data?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
            error={errors.project_id}
            hint="One website per project."
          />
          <TextField label="Website name" value={name} onChange={setName} maxLength={120} placeholder={client ? `${client.business_name} website` : 'Optional'} hint="Only you see this name." />
          {chosen === 'blank' ? (
            <SelectField
              label="Industry"
              value={industry || client?.industry || ''}
              onChange={setIndustry}
              placeholder="Choose…"
              options={tpl.data.industries.map((i) => ({ value: i.id, label: i.name }))}
              error={errors.industry}
              required
            />
          ) : null}
        </div>
        <fieldset className="sg-templates">
          <legend>Start from</legend>
          {tpl.data.templates.map((t) => (
            <label key={t.id} className={`sg-template ${chosen === t.id ? 'on' : ''}`}>
              <input type="radio" name="template" value={t.id} checked={chosen === t.id} onChange={() => setTemplate(t.id)} />
              <span>
                <strong>{t.title}</strong>
                <span className="small muted">{t.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <ErrorNotice error={Object.keys(errors).length ? '' : error} />
        <div className="form-actions">
          <button type="submit" className="btn primary" disabled={busy || !clientId}>
            Create website
          </button>
          <button type="button" className="btn ghost" onClick={() => tab.close()}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
