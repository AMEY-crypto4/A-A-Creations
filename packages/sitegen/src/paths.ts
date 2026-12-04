// Path rules shared by spec validation, asset copying and writeSite.

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'avif'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9 ._()-]*$/;
// Generated files may also start with an underscore (Netlify/Cloudflare `_headers`).
const OUTPUT_SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9 ._()-]*$/;

/**
 * A relative path that cannot escape its folder: forward slashes, no `..`, no absolute
 * or drive paths, no URL schemes, no empty or hidden segments. Returns the reason it fails, or ''.
 */
export function relativePathProblem(p: unknown, maxLength = 200, segment: RegExp = SEGMENT): string {
  if (typeof p !== 'string' || !p) return 'must be a non-empty relative path';
  if (p.length > maxLength) return `is longer than ${maxLength} characters`;
  if (p.includes('\\')) return 'must use forward slashes (/)';
  if (p.startsWith('/')) return 'must be relative, not start with /';
  if (/^[A-Za-z]:/.test(p) || p.includes(':')) return 'must not contain a drive letter or URL scheme';
  if (p.includes('\0')) return 'contains a null byte';
  const segments = p.split('/');
  for (const s of segments) {
    if (s === '' ) return 'contains an empty folder name (//)';
    if (s === '.' || s === '..') return 'must not contain . or .. segments';
    if (!segment.test(s)) return `has an unsupported character in "${s}" (use letters, digits, space, . _ - ( ))`;
  }
  return '';
}

/** Same rules for generated output paths, which may also start a name with _ (e.g. _headers). */
export function outputRelativePathProblem(p: unknown, maxLength = 240): string {
  return relativePathProblem(p, maxLength, OUTPUT_SEGMENT);
}

export function extensionOf(p: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(p);
  return m?.[1]?.toLowerCase() ?? '';
}

/** Problem with a client image path from the spec, or ''. */
export function imagePathProblem(p: unknown): string {
  const base = relativePathProblem(p);
  if (base) return base;
  const s = p as string;
  if (s.toLowerCase().startsWith('assets/')) return 'must not be inside assets/ (reserved for generated files)';
  const ext = extensionOf(s);
  if (!(IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return `must end in .${IMAGE_EXTENSIONS.join(', .')}`;
  return '';
}

/** URL-encodes each path segment for use in src/href (spaces and brackets are allowed in names). */
export function encodePath(p: string): string {
  return p.split('/').map((s) => encodeURIComponent(s)).join('/');
}
