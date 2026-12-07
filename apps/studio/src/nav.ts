// Hash routing: "#/leads/12?x=1". The shell turns every route into a file tab. navigate() opens (or focuses)
// a tab; navigate(to, { replace: true }) swaps the current tab for another page (e.g. "New lead" -> the lead).

export interface Location {
  path: string;
  query: URLSearchParams;
  /** path + query: the tab identity. */
  key: string;
}

export function parseHash(hash: string): Location {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart = '/', queryPart = ''] = raw.split('?', 2);
  const path = `/${pathPart.split('/').filter(Boolean).join('/')}`;
  const query = new URLSearchParams(queryPart);
  const qs = query.toString();
  return { path, query, key: qs ? `${path}?${qs}` : path };
}

let replaceNext = false;

/** True once after navigate(..., { replace: true }); read by the shell. */
export function takeReplaceFlag(): boolean {
  const r = replaceNext;
  replaceNext = false;
  return r;
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  replaceNext = !!opts.replace;
  const target = `#${to}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = to;
  }
}

/** Matches "/leads/:id" against "/leads/12" -> { id: "12" }. */
export function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    const seg = a[i] as string;
    const val = b[i] as string;
    if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(val);
    else if (seg !== val) return null;
  }
  return params;
}

/** Static segments count: "/leads/new" beats "/leads/:id". */
export function specificity(pattern: string): number {
  return pattern
    .split('/')
    .filter(Boolean)
    .reduce((n, s) => n + (s.startsWith(':') ? 1 : 10), 0);
}
