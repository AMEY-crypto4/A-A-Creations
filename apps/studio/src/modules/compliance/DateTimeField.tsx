// A labelled local date-and-time input (same markup and classes as ui.tsx fields). The value is an ISO
// string (UTC); the input shows and edits it in the owner's local time.
import { useId } from 'react';
import type { ReactNode } from 'react';

const p = (n: number) => String(n).padStart(2, '0');

/** ISO -> "YYYY-MM-DDTHH:mm" in local time (what a datetime-local input expects). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (local) -> ISO, or '' when empty or invalid. */
export function fromLocalInput(v: string): string {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function nowIso(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  return d.toISOString();
}

export function DateTimeField({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  testId
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string | undefined;
  hint?: ReactNode;
  required?: boolean;
  testId?: string;
}) {
  const id = useId();
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? (
          <span className="req" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      <input
        id={id}
        type="datetime-local"
        value={toLocalInput(value)}
        max={toLocalInput(new Date(Date.now() + 5 * 60_000).toISOString())}
        onChange={(e) => onChange(fromLocalInput(e.target.value))}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        data-testid={testId}
      />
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
