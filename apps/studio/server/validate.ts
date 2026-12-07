// Hand-written schema checks: types, lengths, enums, formats. Unknown keys are dropped, so a request can
// never set a column the route did not declare (no mass assignment).
import { invalid } from './errors.ts';
import type { FieldErrors } from './errors.ts';
import { DATE_RE } from '../shared/constants.ts';

export type Validator<T> = (value: unknown, path: string, errors: FieldErrors) => T;
export type Shape = Record<string, Validator<unknown>>;
export type Output<S extends Shape> = { [K in keyof S]: S[K] extends Validator<infer T> ? T : never };

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export interface StrOpts {
  max: number;
  min?: number;
  required?: boolean;
  /** Collapse line breaks into spaces (default true). Set false for notes and addresses. */
  oneLine?: boolean;
  pattern?: RegExp;
  message?: string;
  upper?: boolean;
  lower?: boolean;
  /** Extra check run after trimming; return an error message or ''. */
  check?: (s: string) => string;
}

function str(opts: StrOpts): Validator<string> {
  return (value, path, errors) => {
    if (value === undefined || value === null) {
      if (opts.required) errors[path] = 'Required.';
      return '';
    }
    if (typeof value !== 'string') {
      errors[path] = 'Must be text.';
      return '';
    }
    let s = value.replace(CONTROL, '');
    if (opts.oneLine !== false) s = s.replace(/\s*[\r\n]+\s*/g, ' ');
    else s = s.replace(/\r\n?/g, '\n');
    s = s.trim();
    if (opts.upper) s = s.toUpperCase();
    if (opts.lower) s = s.toLowerCase();
    if (!s) {
      if (opts.required) errors[path] = 'Required.';
      return '';
    }
    if (s.length > opts.max) {
      errors[path] = `At most ${opts.max} characters.`;
      return s;
    }
    if (opts.min && s.length < opts.min) {
      errors[path] = `Use at least ${opts.min} characters.`;
      return s;
    }
    if (opts.pattern && !opts.pattern.test(s)) {
      errors[path] = opts.message ?? 'Wrong format.';
      return s;
    }
    if (opts.check) {
      const msg = opts.check(s);
      if (msg) errors[path] = msg;
    }
    return s;
  };
}

function num(opts: { min: number; max: number; integer?: boolean; required?: boolean; default?: number; decimals?: number }): Validator<number> {
  return (value, path, errors) => {
    if (value === undefined || value === null || value === '') {
      if (opts.required || opts.default === undefined) {
        errors[path] = 'Required.';
        return 0;
      }
      return opts.default;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors[path] = 'Must be a number.';
      return 0;
    }
    if (opts.integer && !Number.isInteger(value)) {
      errors[path] = 'Must be a whole number.';
      return value;
    }
    if (opts.decimals !== undefined) {
      const f = 10 ** opts.decimals;
      if (Math.abs(Math.round(value * f) - value * f) > 1e-6) {
        errors[path] = `Use at most ${opts.decimals} decimal places.`;
        return value;
      }
    }
    if (value < opts.min || value > opts.max) {
      errors[path] = `Must be between ${opts.min} and ${opts.max}.`;
    }
    return value;
  };
}

function bool(opts: { default?: boolean } = {}): Validator<boolean> {
  return (value, path, errors) => {
    if (value === undefined || value === null) {
      if (opts.default === undefined) errors[path] = 'Required.';
      return opts.default ?? false;
    }
    if (value === 0 || value === 1) return value === 1; // SQLite stores booleans as 0/1
    if (typeof value !== 'boolean') {
      errors[path] = 'Must be true or false.';
      return false;
    }
    return value;
  };
}

function enumOf<const T extends string>(values: readonly T[], opts: { default?: NoInfer<T> } = {}): Validator<T> {
  return (value, path, errors) => {
    if ((value === undefined || value === null || value === '') && opts.default !== undefined) return opts.default;
    if (typeof value !== 'string' || !(values as readonly string[]).includes(value)) {
      errors[path] = 'Choose one of the listed options.';
      return (opts.default ?? values[0]) as T;
    }
    return value as T;
  };
}

/** Calendar date YYYY-MM-DD. Empty or null gives null unless required. */
export function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function date(opts: { required?: boolean } = {}): Validator<string | null> {
  return (value, path, errors) => {
    if (value === undefined || value === null || value === '') {
      if (opts.required) errors[path] = 'Required.';
      return null;
    }
    if (typeof value !== 'string' || !isValidDate(value)) {
      errors[path] = 'Use a valid date (YYYY-MM-DD).';
      return null;
    }
    return value;
  };
}

function arr<T>(item: Validator<T>, opts: { min?: number; max: number }): Validator<T[]> {
  return (value, path, errors) => {
    if (!Array.isArray(value)) {
      errors[path] = 'Must be a list.';
      return [];
    }
    if (value.length > opts.max) {
      errors[path] = `At most ${opts.max} items.`;
      return [];
    }
    if (opts.min && value.length < opts.min) {
      errors[path] = opts.min === 1 ? 'Add at least one item.' : `At least ${opts.min} items.`;
      return [];
    }
    return value.map((v, i) => item(v, `${path}.${i}`, errors));
  };
}

function obj<S extends Shape>(shape: S): Validator<Output<S>> {
  return (value, path, errors) => {
    const out: Record<string, unknown> = {};
    const src = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    if (!src) errors[path || 'body'] = 'Must be an object.';
    for (const [key, check] of Object.entries(shape)) {
      out[key] = check(src ? src[key] : undefined, path ? `${path}.${key}` : key, errors);
    }
    return out as Output<S>;
  };
}

/** Optional id (positive integer) or null. */
function id(opts: { required?: boolean } = {}): Validator<number | null> {
  return (value, path, errors) => {
    if (value === undefined || value === null || value === '') {
      if (opts.required) errors[path] = 'Required.';
      return null;
    }
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
      errors[path] = 'Must be a valid id.';
      return null;
    }
    return value;
  };
}

/** Optional number: missing or empty gives null. */
function optNum(opts: { min: number; max: number; integer?: boolean; decimals?: number }): Validator<number | null> {
  const check = num({ ...opts, required: true });
  return (value, path, errors) => (value === undefined || value === null || value === '' ? null : check(value, path, errors));
}

/** Optional enum: missing or empty gives null. */
function optEnum<const T extends string>(values: readonly T[]): Validator<T | null> {
  const check = enumOf(values);
  return (value, path, errors) => (value === undefined || value === null || value === '' ? null : check(value, path, errors));
}

export const v = { str, num, optNum, bool, enumOf, optEnum, date, arr, obj, id };

/** Validates a request body against a shape. Throws a 400 with per-field messages. */
export function parse<S extends Shape>(shape: S, input: unknown): Output<S> {
  const errors: FieldErrors = {};
  const out = obj(shape)(input, '', errors);
  if (Object.keys(errors).length) throw invalid(errors);
  return out;
}

/** Positive integer route parameter. */
export function paramId(raw: string | undefined): number {
  const n = Number(raw);
  if (!raw || !/^\d{1,15}$/.test(raw) || !Number.isSafeInteger(n) || n < 1) throw invalid({ id: 'Bad id.' }, 'Bad id.');
  return n;
}

// Common field validators
export const phoneField = v.str({
  max: 20,
  pattern: /^\+?[0-9 ()-]{7,20}$/,
  message: 'Use digits, spaces and an optional + (for example +91 98200 00000).'
});
export const emailField = v.str({ max: 254, lower: true, pattern: /^[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[a-zA-Z]{2,}$/, message: 'Enter a valid email address.' });
export const urlField = v.str({
  max: 300,
  check: (s) => {
    try {
      const u = new URL(s);
      return u.protocol === 'https:' || u.protocol === 'http:' ? '' : 'Use an http(s) link.';
    } catch {
      return 'Enter a full link starting with https://';
    }
  }
});
