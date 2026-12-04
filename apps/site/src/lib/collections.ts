// Helpers for the content collections (src/content.config.ts). Drafts are never published.
import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';

export type Insight = CollectionEntry<'insights'>;
export type CaseStudy = CollectionEntry<'work'>;
export type Testimonial = CollectionEntry<'testimonials'>;

/** Published insight posts, newest first. */
export async function getInsights(): Promise<Insight[]> {
  const posts = await getCollection('insights', (p) => !p.data.draft);
  return posts.sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

/** Published case studies (permission is enforced by the schema), newest first. */
export async function getCaseStudies(): Promise<CaseStudy[]> {
  const items = await getCollection('work', (w) => !w.data.draft);
  return items.sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

/** Testimonials with consent on file (enforced by the schema), newest first. */
export async function getTestimonials(): Promise<Testimonial[]> {
  const items = await getCollection('testimonials');
  return items.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

/** Whole minutes at about 200 words a minute, at least 1. */
export function readingMinutes(markdown: string | undefined): number {
  const words = (markdown ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** "local-seo" -> "Local SEO"; other tags are sentence-cased. */
const TAG_LABELS: Record<string, string> = {
  seo: 'SEO',
  'local-seo': 'Local SEO',
  whatsapp: 'WhatsApp',
  'google-business-profile': 'Google Business Profile'
};
export function tagLabel(tag: string): string {
  const known = TAG_LABELS[tag];
  if (known) return known;
  const words = tag.split('-');
  return words.map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');
}

export function tagHref(tag: string): string {
  return `/insights/tag/${tag}/`;
}

/** Every tag in use, with how many posts carry it, most used first. */
export function tagCounts(posts: Insight[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const p of posts) for (const t of p.data.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Up to `n` other posts, ranked by shared tags and industry, then by date. */
export function relatedInsights(post: Insight, all: Insight[], n = 3): Insight[] {
  return all
    .filter((p) => p.id !== post.id)
    .map((p) => {
      const shared = p.data.tags.filter((t) => post.data.tags.includes(t)).length;
      const sameIndustry = post.data.industry && p.data.industry === post.data.industry ? 1 : 0;
      return { p, score: shared * 2 + sameIndustry };
    })
    .sort((a, b) => b.score - a.score || b.p.data.publishedAt.getTime() - a.p.data.publishedAt.getTime())
    .slice(0, n)
    .map((x) => x.p);
}

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(d);
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
