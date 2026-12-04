// RSS 2.0 feed of insight posts, written by hand (no extra packages). /rss.xml
import type { APIRoute } from 'astro';
import { business, abs } from '../lib/site.ts';
import { getInsights, tagLabel } from '../lib/collections.ts';

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const GET: APIRoute = async () => {
  const posts = await getInsights();
  const latest = posts[0]?.data.updatedAt ?? posts[0]?.data.publishedAt ?? new Date();
  const items = posts
    .map((p) => {
      const url = abs(`/insights/${p.id}/`);
      const categories = p.data.tags.map((t) => `      <category>${xml(tagLabel(t))}</category>`).join('\n');
      return [
        '    <item>',
        `      <title>${xml(p.data.title)}</title>`,
        `      <link>${xml(url)}</link>`,
        `      <guid isPermaLink="true">${xml(url)}</guid>`,
        `      <pubDate>${p.data.publishedAt.toUTCString()}</pubDate>`,
        `      <description>${xml(p.data.description)}</description>`,
        categories,
        '    </item>'
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(`${business.brand.name} insights`)}</title>
    <link>${xml(abs('/insights/'))}</link>
    <atom:link href="${xml(abs('/rss.xml'))}" rel="self" type="application/rss+xml" />
    <description>${xml('Practical website and listing advice for small businesses in India.')}</description>
    <language>en-IN</language>
    <lastBuildDate>${latest.toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
