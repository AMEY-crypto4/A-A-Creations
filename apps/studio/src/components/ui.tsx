// Small UI kit: labelled fields with errors, badges, notices, confirm dialog, timeline + note form,
// WhatsApp link button, toasts. Every value is rendered as text by React (never as HTML).
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { waLink } from '@aa/core';
import { Icon } from './Icon.tsx';
import type { IconName } from './Icon.tsx';
import { errorMessage, post } from '../api.ts';
import { formatDateTime } from '../format.ts';
import type { Activity } from '../types.ts';

// ---------------------------------------------------------------------------------------------- fields

interface FieldBase {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
}

function FieldShell({ id, label, error, hint, required, className, children }: FieldBase & { id: string; children: ReactNode }) {
  return (
    <div className={`field ${className ?? ''}`}>
      <label htmlFor={id}>
        {label}
        {required ? (
          <span className="req" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="error" id={`${id}-error`} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint: unknown, error: unknown): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

export function TextField(
  props: FieldBase & {
    value: string;
    onChange: (value: string) => void;
    type?: 'text' | 'email' | 'tel' | 'url' | 'number' | 'date' | 'password' | 'search';
    placeholder?: string;
    autoComplete?: string;
    inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email' | 'url';
    maxLength?: number;
    readOnly?: boolean;
    autoFocus?: boolean;
    name?: string;
    min?: string;
    max?: string;
    step?: string;
    spellCheck?: boolean;
  }
) {
  const id = useId();
  return (
    <FieldShell id={id} {...props}>
      <input
        id={id}
        name={props.name}
        type={props.type ?? 'text'}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete ?? 'off'}
        inputMode={props.inputMode}
        maxLength={props.maxLength}
        readOnly={props.readOnly}
        autoFocus={props.autoFocus}
        required={props.required}
        min={props.min}
        max={props.max}
        step={props.step}
        spellCheck={props.spellCheck}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy(id, props.hint, props.error)}
      />
    </FieldShell>
  );
}

export function TextArea(props: FieldBase & { value: string; onChange: (value: string) => void; rows?: number; maxLength?: number; placeholder?: string }) {
  const id = useId();
  return (
    <FieldShell id={id} {...props}>
      <textarea
        id={id}
        value={props.value}
        rows={props.rows ?? 3}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy(id, props.hint, props.error)}
      />
    </FieldShell>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField(props: FieldBase & { value: string; onChange: (value: string) => void; options: Option[]; placeholder?: string }) {
  const id = useId();
  return (
    <FieldShell id={id} {...props}>
      <select
        id={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={describedBy(id, props.hint, props.error)}
      >
        {props.placeholder !== undefined ? <option value="">{props.placeholder}</option> : null}
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function Checkbox({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
        {label}
      </label>
      {hint ? (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function options<T extends string>(values: readonly T[], labels: Record<T, string>): Option[] {
  return values.map((v) => ({ value: v, label: labels[v] }));
}

/** Simple form state: values, set(key, value), replace all. */
export function useForm<T extends Record<string, unknown>>(initial: T): [T, <K extends keyof T>(key: K, value: T[K]) => void, (next: T) => void] {
  const [values, setValues] = useState<T>(initial);
  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => setValues((v) => ({ ...v, [key]: value })), []);
  return [values, set, setValues];
}

// ---------------------------------------------------------------------------------------------- display

export type Tone = 'blue' | 'green' | 'red' | 'amber' | 'ink' | 'plain';

export function Badge({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge ${tone === 'plain' ? '' : tone}`}>{children}</span>;
}

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'ok' | 'error' | 'warn'; title?: string; children?: ReactNode; action?: ReactNode }) {
  const icon: IconName = tone === 'ok' ? 'check' : tone === 'info' ? 'info' : 'alert';
  return (
    <div className={`notice ${tone === 'info' ? '' : tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon name={icon} />
      <div className="notice-body">
        {title ? <strong>{title}</strong> : null}
        {title && children ? <div>{children}</div> : children}
      </div>
      {action}
    </div>
  );
}

export function ErrorNotice({ error }: { error: string }) {
  return error ? <Notice tone="error">{error}</Notice> : null;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <p className="loading" role="status">
      {label}…
    </p>
  );
}

export function Empty({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children ? <p>{children}</p> : null}
      {actions ? <div className="actions">{actions}</div> : null}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, badge }: { eyebrow?: string; title: string; subtitle?: ReactNode; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h1>
          {title} {badge}
        </h1>
        {subtitle ? <div className="subtitle">{subtitle}</div> : null}
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </header>
  );
}

export function Link({ to, children, className, ariaLabel }: { to: string; children: ReactNode; className?: string; ariaLabel?: string }) {
  return (
    <a href={`#${to}`} className={className} aria-label={ariaLabel}>
      {children}
    </a>
  );
}

/** Scrollable table container that keyboard users can scroll too. */
export function TableWrap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pctDone = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctDone} aria-label={label}>
      <span style={{ width: `${pctDone}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- WhatsApp

/** Opens wa.me in a new tab with the message prefilled. Disabled (with a reason) when the phone is unusable. */
export function WhatsAppButton({
  phone,
  message,
  label = 'Open WhatsApp',
  small,
  blocked
}: {
  phone: string;
  message: string;
  label?: string;
  small?: boolean;
  /** Do-not-contact: the button is shown disabled with the reason. */
  blocked?: boolean;
}) {
  if (blocked) {
    return (
      <button type="button" className={`btn ${small ? 'small' : ''}`} disabled title="Marked do not contact">
        <Icon name="lock" /> Do not contact
      </button>
    );
  }
  let href = '';
  try {
    href = phone ? waLink(phone, message) : '';
  } catch {
    href = '';
  }
  if (!href) {
    return (
      <button type="button" className={`btn ${small ? 'small' : ''}`} disabled title="Add a phone number with the country code first">
        <Icon name="whatsapp" /> {label}
      </button>
    );
  }
  return (
    <a className={`btn ${small ? 'small' : ''}`} href={href} target="_blank" rel="noopener noreferrer">
      <Icon name="whatsapp" /> {label}
      <span className="sr-only"> (opens WhatsApp in a new tab)</span>
    </a>
  );
}

// ---------------------------------------------------------------------------------------------- dialogs

export function Dialog({ open, title, children, actions, onClose }: { open: boolean; title: string; children: ReactNode; actions: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {open ? (
        <>
          <div className="dialog-body">
            <h2 id={titleId}>{title}</h2>
            {children}
          </div>
          <div className="dialog-actions">{actions}</div>
        </>
      ) : null}
    </dialog>
  );
}

interface ConfirmOptions {
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

/** const [dialog, confirm] = useConfirm(); ... if (await confirm({...})) ... ; render {dialog}. */
export function useConfirm(): [ReactNode, (opts: ConfirmOptions) => Promise<boolean>] {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);
  const finish = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpts(null);
  };
  const dialog = (
    <Dialog
      open={!!opts}
      title={opts?.title ?? ''}
      onClose={() => finish(false)}
      actions={
        <>
          <button type="button" className="btn" onClick={() => finish(false)}>
            Cancel
          </button>
          <button type="button" className={`btn ${opts?.danger ? 'danger solid' : 'primary'}`} onClick={() => finish(true)} autoFocus>
            {opts?.confirmLabel ?? 'Confirm'}
          </button>
        </>
      }
    >
      <div>{opts?.body}</div>
    </Dialog>
  );
  return [dialog, confirm];
}

// ---------------------------------------------------------------------------------------------- toasts

const TOAST_EVENT = 'studio:toast';

export function toast(message: string, tone: 'ok' | 'error' = 'ok'): void {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<Array<{ id: number; message: string; tone: 'ok' | 'error' }>>([]);
  useEffect(() => {
    let n = 0;
    const onToast = (e: Event) => {
      const { message, tone } = (e as CustomEvent<{ message: string; tone: 'ok' | 'error' }>).detail;
      const id = ++n;
      setItems((list) => [...list.slice(-3), { id, message, tone }]);
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4500);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <Icon name={t.tone === 'ok' ? 'check' : 'alert'} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- timeline

const DOT: Record<string, string> = { note: 'note', payment: 'payment', stage: 'stage', status: 'stage', conversion: 'stage' };

export function Timeline({ items, emptyText = 'Nothing yet.' }: { items: Activity[]; emptyText?: string }) {
  if (!items.length) return <p className="muted small">{emptyText}</p>;
  return (
    <ol className="timeline">
      {items.map((a) => (
        <li key={a.id}>
          <span className={`dot ${DOT[a.kind] ?? ''}`} aria-hidden="true" />
          <div>
            <div className="when">
              {formatDateTime(a.at)} · {a.kind.replace(/_/g, ' ')}
              {a.subject ? ` · ${a.subject}` : ''}
            </div>
            <div className="what">{a.summary}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function NoteForm({ endpoint, label = 'Add a note' }: { endpoint: string; label?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await post(endpoint, { text });
      setText('');
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="stack note-form">
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <textarea id={id} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        {error ? (
          <span className="error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
      <div>
        <button type="submit" className="btn small" disabled={busy || !text.trim()}>
          Save note
        </button>
      </div>
    </form>
  );
}
