// Message templates: library with filters and search on the left, the chosen template (fill, preview, send,
// edit) on the right.
import { useState } from 'react';
import { errorMessage, post } from '../../api.ts';
import { useApi, useTabTitle } from '../../hooks.ts';
import { Badge, Checkbox, Empty, ErrorNotice, Loading, PageHeader, SelectField, TextField, options, toast, useConfirm } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABEL, TEMPLATE_CHANNELS, TEMPLATE_CHANNEL_LABEL, TEMPLATE_LANGUAGE_LABEL } from '../../../shared/templates.ts';
import type { MessageTemplate } from '../../../shared/templates.ts';
import type { PageProps } from '../types.ts';
import { NEW_TEMPLATE, TemplateForm } from './TemplateForm.tsx';
import { TemplateUse } from './TemplateUse.tsx';
import './templates.css';

export function TemplatesPage({ query }: PageProps) {
  useTabTitle('Message templates');
  const { data, error, loading } = useApi<{ templates: MessageTemplate[]; owner: Record<string, string> }>('/api/templates');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState(query.get('category') ?? '');
  const [channel, setChannel] = useState('');
  const [archived, setArchived] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<'new' | 'edit' | null>(null);
  const [confirmUi, confirm] = useConfirm();
  const initialPick = query.get('lead') ? `lead:${query.get('lead')}` : query.get('client') ? `client:${query.get('client')}` : '';

  const all = data?.templates ?? [];
  const needle = q.trim().toLowerCase();
  const list = all.filter(
    (t) => !!t.archived_at === archived && (!category || t.category === category) && (!channel || t.channel === channel) && (!needle || `${t.title} ${t.body} ${t.subject}`.toLowerCase().includes(needle))
  );
  const t = all.find((x) => x.id === selected) ?? null;

  async function act(path: string, body: unknown, done: string, select?: (r: { template: MessageTemplate }) => number | null) {
    try {
      const r = await post<{ template: MessageTemplate }>(path, body);
      toast(done);
      if (select) setSelected(select(r));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }
  async function resetAll() {
    if (!(await confirm({ title: 'Reset the built-in templates?', body: 'Every template Studio ships with goes back to its original text and is restored if archived. Templates you added are not touched.', confirmLabel: 'Reset built-in templates' }))) return;
    await act('/api/templates/reset-defaults', {}, 'Built-in templates reset.');
  }

  return (
    <div className="page wide">
      <PageHeader
        eyebrow="Tools"
        title="Message templates"
        subtitle="WhatsApp and email messages with the client’s details filled in. Marketing messages only go to people who agreed."
        actions={
          <>
            <button type="button" className="btn ghost" onClick={() => void resetAll()}><Icon name="refresh" /> Reset built-in</button>
            <button type="button" className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" /> New template</button>
          </>
        }
      />
      <div className="tpl-layout">
        <section className="card tpl-library" aria-label="Template library">
          <div className="tpl-filters">
            <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Words in the title or message" />
            <SelectField label="Category" value={category} onChange={setCategory} placeholder="All categories" options={options(TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABEL)} />
            <SelectField label="Channel" value={channel} onChange={setChannel} placeholder="All channels" options={options(TEMPLATE_CHANNELS, TEMPLATE_CHANNEL_LABEL)} />
            <Checkbox label="Show archived" checked={archived} onChange={setArchived} />
          </div>
          {loading ? <Loading /> : error ? <ErrorNotice error={error} /> : !list.length ? <Empty title="No templates match">Clear the filters or add a new template.</Empty> : (
            <ul className="tpl-list">
              {list.map((x) => (
                <li key={x.id}>
                  <button type="button" className={`tpl-item ${x.id === selected ? 'selected' : ''}`} aria-pressed={x.id === selected} onClick={() => { setSelected(x.id); setEditing(null); }}>
                    <span className="tpl-item-title">{x.title}</span>
                    <span className="tpl-item-meta">
                      <Badge tone={x.purpose === 'marketing' ? 'blue' : 'plain'}>{TEMPLATE_CHANNEL_LABEL[x.channel]}</Badge>
                      <span className="small muted">{TEMPLATE_CATEGORY_LABEL[x.category]}</span>
                      {x.language !== 'en' ? <Badge tone="amber">{TEMPLATE_LANGUAGE_LABEL[x.language]}{x.is_draft ? ' draft' : ''}</Badge> : null}
                      {x.modified ? <span className="small muted">edited</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="tpl-detail">
          {editing ? (
            <TemplateForm
              key={editing === 'new' ? 'new' : t?.id}
              id={editing === 'edit' && t ? t.id : null}
              initial={editing === 'edit' && t ? { ...t, is_draft: !!t.is_draft } : NEW_TEMPLATE}
              onDone={(saved) => { setEditing(null); if (saved) setSelected(saved.id); }}
            />
          ) : t ? (
            <section className="card" aria-labelledby="tpl-title">
              <div className="card-head">
                <div>
                  <h2 id="tpl-title" className="section-title">{t.title}</h2>
                  <p className="small muted">{TEMPLATE_CHANNEL_LABEL[t.channel]} · {TEMPLATE_CATEGORY_LABEL[t.category]} · {t.purpose === 'marketing' ? 'Marketing' : 'Service'}{t.audience === 'customers' ? ' · for the client’s customers' : ''}</p>
                </div>
                <div className="tpl-tools">
                  <button type="button" className="btn small" onClick={() => setEditing('edit')}><Icon name="edit" /> Edit</button>
                  <button type="button" className="btn small" onClick={() => void act(`/api/templates/${t.id}/duplicate`, {}, 'Copy made.', (r) => r.template.id)}>Duplicate</button>
                  {t.seed_key && t.modified ? <button type="button" className="btn small" onClick={() => void act(`/api/templates/${t.id}/reset`, {}, 'Back to the original text.')}>Reset</button> : null}
                  <button type="button" className="btn small ghost" onClick={() => void act(`/api/templates/${t.id}/archive`, { archived: !t.archived_at }, t.archived_at ? 'Restored.' : 'Archived.', () => null)}>{t.archived_at ? 'Restore' : 'Archive'}</button>
                </div>
              </div>
              <TemplateUse key={t.id} t={t} owner={data?.owner ?? {}} initialPick={initialPick} />
            </section>
          ) : (
            <section className="card"><Empty title="Pick a template">Choose one on the left to fill it in for a lead or client.</Empty></section>
          )}
        </div>
      </div>
      {confirmUi}
    </div>
  );
}
