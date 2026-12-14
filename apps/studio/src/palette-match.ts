// Matching and ranking for the command palette (Ctrl K / Cmd K). Pure functions with no DOM or React, so the
// unit tests in apps/studio/test/palette.test.ts run them in Node.

/** Lower case, accents removed, "&" read as "and", runs of spaces and punctuation collapsed to one space. */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * How well `query` matches `text`: 0 means no match, higher is better.
 * Whole text 1000, start of text 800, a whole word 700, start of a word 600, anywhere 400, every query word
 * starts a word in the text 300, letters in order (for example "nq" in "New quote") up to 150.
 */
export function matchScore(query: string, text: string): number {
  const q = normalise(query);
  const t = normalise(text);
  if (!q || !t) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800;
  const padded = ` ${t} `;
  if (padded.includes(` ${q} `)) return 700;
  if (padded.includes(` ${q}`)) return 600;
  if (t.includes(q)) return 400;
  const words = t.split(' ');
  const parts = q.split(' ');
  if (parts.length > 1 && parts.every((p) => words.some((w) => w.startsWith(p)))) return 300;
  return subsequenceScore(q.replace(/ /g, ''), t);
}

/** Letters of q in order inside t; tighter and earlier matches score higher (max 150). 0 when q is a single letter. */
function subsequenceScore(q: string, t: string): number {
  if (q.length < 2) return 0;
  let from = 0;
  let first = -1;
  let gaps = 0;
  let last = -1;
  for (const ch of q) {
    const at = t.indexOf(ch, from);
    if (at < 0) return 0;
    if (first < 0) first = at;
    if (last >= 0) gaps += at - last - 1;
    last = at;
    from = at + 1;
  }
  return Math.max(1, 150 - gaps * 4 - first * 2);
}

export interface Rankable {
  label: string;
  /** Extra words that should find this entry ("bill" for Invoices). Matched as whole words or word starts only. */
  keywords?: readonly string[];
}

/** Best score of the label, or of a keyword (slightly lower so a label match wins a tie). */
export function entryScore(query: string, entry: Rankable): number {
  let best = matchScore(query, entry.label);
  for (const k of entry.keywords ?? []) {
    const s = matchScore(query, k);
    // Keywords only count when they match a whole word or the start of one: fuzzy keyword hits are noise.
    if (s >= 600) best = Math.max(best, s - 50);
  }
  return best;
}

/**
 * Entries that match `query`, best first; ties keep their original order. An empty query returns every entry
 * unchanged. `limit` caps the result.
 */
export function rankEntries<T extends Rankable>(query: string, entries: readonly T[], limit = Infinity): T[] {
  if (!normalise(query)) return entries.slice(0, limit);
  return entries
    .map((entry, index) => ({ entry, index, score: entryScore(query, entry) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((x) => x.entry);
}

export interface ShortcutKey {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Ctrl+K or Cmd+K (also on non-Latin keyboard layouts, by the physical K key). Alt/AltGr combinations are left alone. */
export function isPaletteShortcut(e: ShortcutKey): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
  return e.key.toLowerCase() === 'k' || e.code === 'KeyK';
}

/** "⌘ K" on Apple devices, "Ctrl K" everywhere else. */
export function shortcutLabel(platform: string): string {
  return /mac|iphone|ipad|ipod/i.test(platform) ? '⌘ K' : 'Ctrl K';
}
