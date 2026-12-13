// Add or edit a template. {{variables}} are listed so the owner can click to insert them.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { fieldErrors, errorMessage, post, put } from '../../api.ts';
import type { FieldErrors } from '../../api.ts';
import { Checkbox, SelectField, TextArea, TextField, options, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import {
  KNOWN_VARIABLES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABEL,
  TEMPLATE_CHANNELS,
  TEMPLATE_CHANNEL_LABEL,
  TEMPLATE_LANGUAGES,
  TEMPLATE_LANGUAGE_LABEL
} from '../../../shared/templates.ts';
import type { MessageTemplate, TemplateAudience, TemplateCategory, TemplateChannel, TemplateLanguage, TemplatePurpose } from '../../../shared/templates.ts';

export type TemplateDraft = Pick<MessageTemplate, 'title' | 'category' | 'channel' | 'purpose' | 'audience' | 'language' | 'subject' | 'body'> & { is_draft: boolean };

export const NEW_TEMPLATE: TemplateDraft = { title: '', category: 'other', channel: 'whatsapp', purpose: 'marketing', audience: 'contact', language: 'en', is_draft: false, subject: '', body: '' };

export function TemplateForm({ initial, id, onDone }: { initial: TemplateDraft; id: number | null; onDone: (saved: MessageTemplate | null) => void }) {
  const [t, setT] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof TemplateDraft>(k: K, v: TemplateDraft[K]) => setT((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = id ? await put<{ template: MessageTemplate }>(`/api/templates/${id}`, t) : await post<{ template: MessageTemplate }>('/api/templates', t);
      toast('Template saved.');
      onDone(res.template);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card tpl-form" onSubmit={submit} aria-label={id ? 'Edit template' : 'New template'}>
      <h2 className="section-title">{id ? 'Edit template' : 'New template'}</h2>
      <div className="form-grid">
        <TextField label="Title" value={t.title} onChange={(v) => set('title', v)} maxLength={100} required error={errors.title} className="span-2" />
        <SelectField label="Category" value={t.category} onChange={(v) => set('category', v as TemplateCategory)} options={options(TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABEL)} />
        <SelectField label="Channel" value={t.channel} onChange={(v) => set('channel', v as TemplateChannel)} options={options(TEMPLATE_CHANNELS, TEMPLATE_CHANNEL_LABEL)} />
        <SelectField
          label="Kind of message"
          value={t.purpose}
          onChange={(v) => set('purpose', v as TemplatePurpose)}
          options={[{ value: 'marketing', label: 'Marketing (needs consent)' }, { value: 'service', label: 'Service (about work they asked for)' }]}
          hint="Marketing messages are blocked for people without opt-in or marked do not contact."
        />
        <SelectField
          label="Who reads it"
          value={t.audience}
          onChange={(v) => set('audience', v as TemplateAudience)}
          options={[{ value: 'contact', label: 'The lead or client you pick' }, { value: 'customers', label: 'Your client’s customers (copy and hand over)' }]}
        />
        <SelectField label="Language" value={t.language} onChange={(v) => set('language', v as TemplateLanguage)} options={options(TEMPLATE_LANGUAGES, TEMPLATE_LANGUAGE_LABEL)} />
        <Checkbox label="Draft (wording still to check)" checked={t.is_draft} onChange={(v) => set('is_draft', v)} />
        {t.channel === 'email' ? <TextField label="Email subject" value={t.subject} onChange={(v) => set('subject', v)} maxLength={200} error={errors.subject} className="span-2" /> : null}
        <TextArea label="Message" value={t.body} onChange={(v) => set('body', v)} maxLength={4000} rows={9} required error={errors.body} className="span-2" />
      </div>
      <details className="tpl-vars">
        <summary>Fields you can use</summary>
        <p className="muted small">Type them in double braces. Anything else in braces, like {'{{issue}}'}, becomes a box to fill in before sending.</p>
        <ul>
          {Object.entries(KNOWN_VARIABLES).map(([k, label]) => (
            <li key={k}>
              <button type="button" className="btn small ghost" onClick={() => set('body', `${t.body}{{${k}}}`)}>
                <code>{`{{${k}}}`}</code>
              </button>
              <span className="small muted">{label}</span>
            </li>
          ))}
        </ul>
      </details>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={busy}>
          <Icon name="check" /> Save template
        </button>
        <button type="button" className="btn ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
