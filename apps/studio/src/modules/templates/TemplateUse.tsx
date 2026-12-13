// Use a template: pick a lead or client, fill the gaps, check consent, then copy / open WhatsApp / open email.
import { useState } from 'react';
import { useApi } from '../../hooks.ts';
import { Badge, ErrorNotice, Notice, SelectField, TextField, WhatsAppButton, toast } from '../../components/ui.tsx';
import { Icon } from '../../components/Icon.tsx';
import { KNOWN_VARIABLES, TEMPLATE_CHANNEL_LABEL, consentGate, fillTemplate, templateVariables } from '../../../shared/templates.ts';
import type { ConsentTarget, MessageTemplate } from '../../../shared/templates.ts';
import type { Client, Lead } from '../../types.ts';

interface Context {
  target: ConsentTarget & { id: number; business_name: string; phone: string; email: string };
  values: Record<string, string>;
  quotes: Array<{ id: number; label: string }>;
  invoices: Array<{ id: number; label: string }>;
  quote_id: number | null;
  invoice_id: number | null;
}

export function TemplateUse({ t, owner, initialPick }: { t: MessageTemplate; owner: Record<string, string>; initialPick: string }) {
  const [pick, setPick] = useState(initialPick);
  const [quote, setQuote] = useState('');
  const [invoice, setInvoice] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const leads = useApi<{ leads: Lead[] }>('/api/leads', { live: false }).data?.leads ?? [];
  const clients = useApi<{ clients: Client[] }>('/api/clients', { live: false }).data?.clients ?? [];
  const [kind, id] = pick.split(':');
  const qs = pick ? `${kind}=${id}${quote ? `&quote=${quote}` : ''}${invoice ? `&invoice=${invoice}` : ''}` : '';
  const ctx = useApi<Context>(qs ? `/api/templates/context?${qs}` : null);
  const c = ctx.data;
  const values = { ...owner, ...(c?.values ?? {}), ...Object.fromEntries(Object.entries(typed).filter(([, v]) => v.trim())) };
  const body = fillTemplate(t.body, values);
  const subject = fillTemplate(t.subject, values);
  const vars = templateVariables(t.subject, t.body);
  const custom = vars.filter((v) => !(v in KNOWN_VARIABLES));
  const known = vars.filter((v) => v in KNOWN_VARIABLES && !values[v]);
  const gate = consentGate(c?.target ?? null, t.purpose, t.channel, t.audience);
  const missing = [...new Set([...body.missing, ...subject.missing])];
  const toContact = t.audience === 'contact' && (t.channel === 'whatsapp' || t.channel === 'email');

  async function copy() {
    try {
      await navigator.clipboard.writeText(t.channel === 'email' && subject.text ? `${subject.text}\n\n${body.text}` : body.text);
      toast('Copied.');
    } catch {
      toast('Could not copy. Select the text and copy it instead.', 'error');
    }
  }

  const mailto = c?.target.email ? `mailto:${encodeURIComponent(c.target.email)}?subject=${encodeURIComponent(subject.text)}&body=${encodeURIComponent(body.text)}` : '';
  return (
    <div className="stack">
      {toContact ? (
        <div className="form-grid">
          <SelectField
            label="Send to"
            value={pick}
            onChange={(v) => {
              setPick(v);
              setQuote('');
              setInvoice('');
            }}
            placeholder="Pick a lead or client"
            options={[...clients.map((x) => ({ value: `client:${x.id}`, label: `Client: ${x.business_name}` })), ...leads.map((x) => ({ value: `lead:${x.id}`, label: `Lead: ${x.business_name}` }))]}
          />
          {c && c.quotes.length > 1 && vars.some((v) => v.startsWith('quote.')) ? <SelectField label="Quote" value={quote || String(c.quote_id ?? '')} onChange={setQuote} options={c.quotes.map((q) => ({ value: String(q.id), label: q.label }))} /> : null}
          {c && c.invoices.length > 1 && vars.some((v) => v.startsWith('invoice.')) ? <SelectField label="Invoice" value={invoice || String(c.invoice_id ?? '')} onChange={setInvoice} options={c.invoices.map((q) => ({ value: String(q.id), label: q.label }))} /> : null}
        </div>
      ) : null}
      {ctx.error ? <ErrorNotice error={ctx.error} /> : null}
      {custom.length ? (
        <div className="form-grid">
          {custom.map((v) => (
            <TextField key={v} label={`Fill in: ${v.replace(/[._]/g, ' ')}`} value={typed[v] ?? ''} onChange={(x) => setTyped((all) => ({ ...all, [v]: x }))} maxLength={300} />
          ))}
        </div>
      ) : null}
      {gate.level !== 'ok' ? (
        <Notice tone={gate.level === 'block' ? 'error' : 'warn'} title={gate.level === 'block' ? `${TEMPLATE_CHANNEL_LABEL[t.channel]} is off for this marketing message` : 'Check before sending'}>
          {gate.reasons.join(' ')}
        </Notice>
      ) : null}
      {t.is_draft ? <Notice tone="warn" title="Draft wording">Read and correct this translation before sending it to anyone.</Notice> : null}
      <div className="tpl-preview" aria-label="Preview" data-testid="tpl-preview">
        {t.channel === 'email' && t.subject ? <p className="tpl-subject"><strong>Subject:</strong> {subject.text}</p> : null}
        <p className="tpl-body">{body.text}</p>
      </div>
      {missing.length ? (
        <p className="small muted">
          Still empty: {missing.map((m) => <Badge key={m} tone="amber">{m}</Badge>)} {known.length && pick ? 'Studio has no value for these yet (for example no quote or invoice).' : ''}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="btn primary" onClick={() => void copy()}>
          <Icon name="list" /> Copy
        </button>
        {t.channel === 'whatsapp' && toContact ? (
          gate.allowed && c ? <WhatsAppButton phone={c.target.phone} message={body.text} label="Open in WhatsApp" /> : (
            <button type="button" className="btn" disabled title={c ? gate.reasons.join(' ') : 'Pick a lead or client first'}>
              <Icon name={c ? 'lock' : 'whatsapp'} /> Open in WhatsApp
            </button>
          )
        ) : null}
        {t.channel === 'email' && toContact ? (
          gate.allowed && mailto ? (
            <a className="btn" href={mailto}>
              <Icon name="external" /> Open email
            </a>
          ) : (
            <button type="button" className="btn" disabled title={!c ? 'Pick a lead or client first' : !c.target.email ? 'No email address on the record' : gate.reasons.join(' ')}>
              <Icon name="external" /> Open email
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}
