// Content collections. Files whose names start with "_" (templates, notes) are never built.
//   insights      Markdown articles in src/content/insights/  -> /insights/, /insights/<id>/, /rss.xml
//   work          Case studies in src/content/work/            -> /work/ and /work/<id>/ (empty for now)
//   testimonials  YAML/JSON in src/content/testimonials/       -> shown on / and /work/ (empty for now)
// The schemas below are the rules: a build fails if an entry breaks them, so nothing unproven can
// slip onto the site (a case study needs `permission: true`, a testimonial `consentOnFile: true`).
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import industriesJson from '../../../content/industries.json' with { type: 'json' };

const industryIds = (industriesJson as { industries: Array<{ id: string }> }).industries.map((i) => i.id);
const industry = z.string().refine((v) => industryIds.includes(v), { message: `industry must be one of: ${industryIds.join(', ')}` });
const tag = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'tags are lower-case words joined by hyphens, e.g. local-seo');

const insights = defineCollection({
  loader: glob({ pattern: ['**/*.md', '!**/_*'], base: './src/content/insights' }),
  schema: z.object({
    title: z.string().min(10).max(90),
    description: z.string().min(50).max(170),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    author: z.string().min(2),
    tags: z.array(tag).min(1).max(6),
    industry: industry.optional(),
    draft: z.boolean().default(false)
  })
});

const work = defineCollection({
  loader: glob({ pattern: ['**/*.md', '!**/_*'], base: './src/content/work' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(10).max(90),
      client: z.string().min(2),
      industry,
      summary: z.string().min(50).max(170),
      problem: z.string().min(20),
      built: z.array(z.string()).min(1),
      /** Only results that were actually measured, with how they were measured. */
      results: z
        .array(z.object({ label: z.string(), value: z.string(), measuredHow: z.string().min(10) }))
        .default([]),
      url: z.url().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      publishedAt: z.coerce.date(),
      /** Written permission from the client to publish this case study. Must be true. */
      permission: z.literal(true),
      draft: z.boolean().default(false)
    })
});

const testimonials = defineCollection({
  loader: glob({ pattern: ['**/*.{yaml,yml,json}', '!**/_*'], base: './src/content/testimonials' }),
  schema: z.object({
    quote: z.string().min(10).max(600),
    name: z.string().min(2),
    business: z.string().min(2),
    role: z.string().optional(),
    industry: industry.optional(),
    date: z.coerce.date(),
    /** The person agreed in writing to this exact quote being published with their name. Must be true. */
    consentOnFile: z.literal(true)
  })
});

export const collections = { insights, work, testimonials };
