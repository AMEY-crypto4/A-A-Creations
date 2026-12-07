// Reads and writes content/business.json (path from STUDIO_BUSINESS_JSON). Only the public fields listed in
// PUBLIC_FIELDS can be changed; every other key (including "$comment" notes and "notices") is kept as is.
// Writes are atomic: a temp file in the same folder, then rename over the original.
import { readFileSync, renameSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { isPlaceholder } from '@aa/core';
import type { Business } from '@aa/core';
import { v } from './validate.ts';
import type { Validator } from './validate.ts';
import { invalid } from './errors.ts';
import type { FieldErrors } from './errors.ts';
import { GSTIN_RE, UDYAM_RE } from '../shared/constants.ts';

let cache: { file: string; mtimeMs: number; data: Business } | null = null;

export function readBusinessRaw(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/** Current business details (re-read when the file changes). */
export function loadBusiness(file: string): Business {
  const st = statSync(file);
  if (cache && cache.file === file && cache.mtimeMs === st.mtimeMs) return cache.data;
  const data = readBusinessRaw(file) as unknown as Business;
  cache = { file, mtimeMs: st.mtimeMs, data };
  return data;
}

/** Lets a TODO(real-content) placeholder through unchanged; otherwise runs the real check. */
function orPlaceholder<T>(check: Validator<T>): Validator<T | string> {
  return (value, p, errors) => {
    if (typeof value === 'string' && isPlaceholder(value)) return value.trim().slice(0, 300);
    return check(value, p, errors);
  };
}

const text = (max: number, required = false) => orPlaceholder(v.str({ max, required }));
const email = (required = true) =>
  orPlaceholder(v.str({ max: 254, required, lower: true, pattern: /^[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[a-zA-Z]{2,}$/, message: 'Enter a valid email address.' }));
const httpsUrl = (required = false) =>
  orPlaceholder(
    v.str({
      max: 300,
      required,
      check: (s) => {
        try {
          const u = new URL(s);
          return u.protocol === 'https:' ? '' : 'Use an https:// link.';
        } catch {
          return 'Enter a full link starting with https://';
        }
      }
    })
  );

/** Editable public fields, section by section. Anything not listed here is never written. */
export const PUBLIC_FIELDS: Record<string, Record<string, Validator<unknown>>> = {
  brand: { name: text(80, true), shortName: text(30, true), tagline: text(140), description: text(500) },
  owner: { displayName: text(60, true), fullName: text(100, true), role: text(80) },
  contact: {
    email: email(),
    phoneE164: orPlaceholder(v.str({ max: 16, required: true, pattern: /^\+[1-9][0-9]{9,14}$/, message: 'Use the +91 format with no spaces, for example +919800000000.' })),
    phoneDisplay: text(30, true),
    whatsapp: orPlaceholder(v.str({ max: 15, required: true, pattern: /^[1-9][0-9]{9,14}$/, message: 'Digits only with the country code, for example 919800000000.' })),
    whatsappDefaultMessage: text(300),
    hours: text(80),
    replyPromise: text(140)
  },
  location: {
    city: text(60, true),
    region: text(60, true),
    country: orPlaceholder(v.str({ max: 2, required: true, upper: true, pattern: /^[A-Z]{2}$/, message: 'Two-letter country code, for example IN.' })),
    areaServed: text(80),
    publishStreetAddress: v.bool()
  },
  site: { url: httpsUrl(true) },
  legal: {
    tradeName: text(120, true),
    legalName: text(160, true),
    entityType: text(60, true),
    udyamNumber: orPlaceholder(v.str({ max: 19, upper: true, pattern: UDYAM_RE, message: 'Use the Udyam format UDYAM-XX-00-0000000.' })),
    gstRegistered: v.bool(),
    gstin: orPlaceholder(v.str({ max: 15, upper: true, pattern: GSTIN_RE, message: 'A GSTIN has 15 characters, for example 27ABCDE1234F1Z5.' })),
    jurisdictionCity: text(60, true)
  },
  grievance: {
    officerName: text(100, true),
    officerRole: text(80),
    email: email(),
    acknowledgeWithinDays: v.num({ min: 1, max: 30, integer: true }),
    resolveWithinDays: v.num({ min: 1, max: 90, integer: true })
  },
  social: { instagram: httpsUrl(), facebook: httpsUrl(), linkedin: httpsUrl(), googleBusinessProfile: httpsUrl() }
};

export type PublicPatch = Record<string, Record<string, unknown>>;

export function validatePublicProfile(input: unknown): PublicPatch {
  const errors: FieldErrors = {};
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: PublicPatch = {};
  for (const [section, fields] of Object.entries(PUBLIC_FIELDS)) {
    const sec = src[section] && typeof src[section] === 'object' ? (src[section] as Record<string, unknown>) : {};
    out[section] = {};
    for (const [key, check] of Object.entries(fields)) {
      (out[section] as Record<string, unknown>)[key] = check(sec[key], `${section}.${key}`, errors);
    }
  }
  const legal = out.legal as Record<string, unknown>;
  if (legal.gstRegistered === true && (!legal.gstin || isPlaceholder(legal.gstin))) {
    errors['legal.gstin'] = 'Enter your GSTIN, or untick "GST registered".';
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return out;
}

/** Applies a validated patch, keeping key order, "$comment" keys and unlisted keys. Returns changed field paths. */
export function writeBusinessPublic(file: string, patch: PublicPatch): string[] {
  const raw = readBusinessRaw(file);
  const changed: string[] = [];
  for (const [section, fields] of Object.entries(patch)) {
    const target = raw[section] && typeof raw[section] === 'object' ? (raw[section] as Record<string, unknown>) : {};
    for (const [key, value] of Object.entries(fields)) {
      if (target[key] !== value) {
        target[key] = value;
        changed.push(`${section}.${key}`);
      }
    }
    raw[section] = target;
  }
  if (!changed.length) return changed;
  const dir = path.dirname(file);
  const tmp = path.join(dir, `.${path.basename(file)}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    writeFileSync(tmp, `${JSON.stringify(raw, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    renameSync(tmp, file);
  } catch (err) {
    try {
      unlinkSync(tmp);
    } catch {
      /* temp file may not exist */
    }
    throw err;
  }
  cache = null;
  return changed;
}

/** Dotted paths whose value is still a TODO(real-content) placeholder ("$comment" notes excluded). */
export function findPlaceholders(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object') return [];
  const out: string[] = [];
  for (const [k, val] of Object.entries(obj as Record<string, unknown>)) {
    if (k === '$comment') continue;
    const p = prefix ? `${prefix}.${k}` : k;
    if (isPlaceholder(val)) out.push(p);
    else if (val && typeof val === 'object') out.push(...findPlaceholders(val, p));
  }
  return out;
}

/** The "$comment" note of each section, shown as help text in the profile form. */
export function sectionComments(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof raw.$comment === 'string') out._file = raw.$comment;
  for (const [k, val] of Object.entries(raw)) {
    if (val && typeof val === 'object' && typeof (val as Record<string, unknown>).$comment === 'string') {
      out[k] = (val as Record<string, unknown>).$comment as string;
    }
  }
  return out;
}
