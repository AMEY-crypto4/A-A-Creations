// Date-time fields typed by the owner in the Compliance centre (breach times, withdrawal and notice times).
import type { Validator } from './validate.ts';
import { badRequest } from './errors.ts';

const ISO_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** An ISO date-time with a zone (the UI converts datetime-local to ISO). Normalised to UTC "Z" form. */
export function when(opts: { required?: boolean } = {}): Validator<string | null> {
  return (value, path, errors) => {
    if (value === undefined || value === null || value === '') {
      if (opts.required) errors[path] = 'Required.';
      return null;
    }
    if (typeof value !== 'string' || !ISO_TIME_RE.test(value) || Number.isNaN(Date.parse(value))) {
      errors[path] = 'Use a valid date and time.';
      return null;
    }
    return new Date(value).toISOString();
  };
}

/** Times the owner types cannot be in the future (5 minutes of clock drift allowed). */
export function notFuture(nowMs: number, fields: Record<string, string | null>): void {
  const bad = Object.entries(fields).filter(([, x]) => x && Date.parse(x) > nowMs + 5 * 60_000);
  if (bad.length) throw badRequest('A time cannot be in the future.', Object.fromEntries(bad.map(([k]) => [k, 'Cannot be in the future.'])));
}
