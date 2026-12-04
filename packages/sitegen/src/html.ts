// Auto-escaping HTML templates. Every interpolated value is passed through escapeHtml
// unless it is already SafeHtml (made by `html` or `raw`). This makes "forgot to escape"
// impossible for normal code: a client's business name can never become markup.
import { escapeHtml } from '@aa/core';

export interface SafeHtml {
  readonly __safeHtml: string;
}

function isSafe(value: unknown): value is SafeHtml {
  return typeof value === 'object' && value !== null && typeof (value as SafeHtml).__safeHtml === 'string';
}

/** Marks a string as trusted markup. Only use for markup built by this package, never for spec text. */
export function raw(markup: string): SafeHtml {
  return { __safeHtml: markup };
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return '';
  if (isSafe(value)) return value.__safeHtml;
  if (Array.isArray(value)) return value.map(render).join('');
  return escapeHtml(String(value));
}

/** Tagged template: html`<p>${text}</p>` escapes `text`; nested html`` and arrays are kept as markup. */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0] ?? '';
  for (let i = 0; i < values.length; i++) out += render(values[i]) + (strings[i + 1] ?? '');
  return raw(out);
}

export function toString(value: SafeHtml): string {
  return value.__safeHtml;
}

/** Joins SafeHtml parts with a separator (separator is literal markup). */
export function join(parts: SafeHtml[], separator = ''): SafeHtml {
  return raw(parts.map((p) => p.__safeHtml).join(separator));
}
