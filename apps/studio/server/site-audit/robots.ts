// robots.txt (RFC 9309): groups by user-agent, Allow/Disallow with * and $, the longest match wins and Allow
// wins a tie. Studio's product token is "AAStudio"; without a group for it, the "*" group applies.

export interface RobotsGroup {
  agents: string[];
  rules: Array<{ allow: boolean; path: string }>;
}

export interface Robots {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export const ROBOTS_TOKEN = 'aastudio';

export function parseRobots(text: string): Robots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.slice(0, 512 * 1024).split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = (m[1] as string).toLowerCase();
    const value = (m[2] as string).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.split('/')[0]?.trim().toLowerCase() ?? '');
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      if (!current) continue;
      if (key === 'disallow' && !value) continue;
      current.rules.push({ allow: key === 'allow', path: value });
    } else if (key === 'sitemap') {
      if (value) sitemaps.push(value.slice(0, 500));
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp(`^${body.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`);
  return re.test(path);
}

function normalisePath(p: string): string {
  // Compare with the same percent-encoding on both sides.
  try {
    return encodeURI(decodeURI(p));
  } catch {
    return p;
  }
}

/** True when the path (pathname + search) may be fetched by our user agent. */
export function robotsAllows(robots: Robots, path: string, token = ROBOTS_TOKEN): boolean {
  if (path === '/robots.txt') return true;
  const mine = robots.groups.filter((g) => g.agents.includes(token));
  const groups = mine.length ? mine : robots.groups.filter((g) => g.agents.includes('*'));
  if (!groups.length) return true;
  const target = normalisePath(path);
  let best: { allow: boolean; length: number } | null = null;
  for (const g of groups) {
    for (const r of g.rules) {
      const pattern = normalisePath(r.path);
      if (!patternMatches(pattern, target)) continue;
      const length = pattern.length;
      if (!best || length > best.length || (length === best.length && r.allow && !best.allow)) best = { allow: r.allow, length };
    }
  }
  return best ? best.allow : true;
}
