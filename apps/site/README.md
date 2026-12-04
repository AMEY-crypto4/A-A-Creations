# A&A Creations public website (apps/site)

The marketing site: static pages built with Astro, one Netlify Function for the forms
(`/api/enquiry`), no cookies, no analytics. Every price, phone number and business detail comes from
`content/*.json` through `@aa/core`, so you change a fact in one place and every page follows.

All commands run from the **repository root**.

## Everyday changes

| I want to change… | Edit | Notes |
|---|---|---|
| Words on a page | `apps/site/src/copy/en/*.ts` | One file per page or group (`home.ts`, `pricing.ts`, `privacy.ts`…). Shared bits (nav, footer, form labels) are in `common.ts` |
| Prices, packages, add-ons | `content/pricing.json` | Never type a price into copy or a post; pages read it from here. The USD rate is `usd.inrPerUsd` |
| Business name, email, WhatsApp, owner name, Udyam number, address | Studio → Business profile (`npm run studio`) | Studio writes `content/business.json` safely. Values marked `TODO(real-content)` never show on the site until you fill them in |
| Industries and bundles | `content/industries.json` | Each industry gets a page at `/industries/<id>/` |
| Privacy Notice or Terms | `src/copy/en/privacy.ts`, `terms.ts` | Then bump the version and date in `content/business.json` → `notices`, or the forms keep the old version |

After any change: build and test (below), then deploy.

## Add an insight post (blog)

1. Copy `src/content/insights/_TEMPLATE.md` to `src/content/insights/<url-slug>.md`. The file name
   becomes the address: `/insights/<url-slug>/`.
2. Fill in the front matter (title 10–90 characters, description 50–170, `publishedAt`, `tags` in
   lower-case-with-dashes, optional `industry`). Keep `draft: true` while writing; set it to
   `false` to publish.
3. Follow the rules in the template: no statistics or numbers you cannot source, no invented clients,
   no prices typed in (link to `/pricing/`), never "ISO certified", "ISO compliant", "DPDP compliant"
   or "fully secure".

Tag pages, the RSS feed (`/rss.xml`), related posts, reading time and the sitemap update themselves.

## Add a case study or testimonial (only with written permission)

- **Case study:** copy `src/content/work/_TEMPLATE.md` to `src/content/work/<client-slug>.md`. The
  build refuses it unless the front matter says `permission: true`, which you only set once the
  client has agreed in writing (keep that email or WhatsApp message). List `results` only if you
  measured them, and say how. A cover image (optional) goes next to the file.
- **Testimonial:** copy `src/content/testimonials/_TEMPLATE.yaml` to a new `.yaml` file. The build
  refuses it unless `consentOnFile: true`. Use the client's exact words.

While these folders hold only templates, the Work page and home page show no case studies or quotes
at all (no placeholders).

## Build, test, preview

```sh
npm run build:site                              # demos + site → apps/site/dist
npm run preview:site                            # http://127.0.0.1:4321 (serves dist)
npm run dev:site                                # live-reload while editing

cd apps/site && npx astro check && cd ../..     # type-check pages
npx vitest run apps/site                        # form function unit tests
npx playwright test -c tests/e2e/site.config.ts # every page at 360/768/1280, CSP, axe, forms
```

The e2e suite starts `astro preview` itself (port 4321) and writes screenshots to
`test-results/site/`. It needs Google Chrome installed.

Brand images (Open Graph card, favicons, app icons) are generated from the brand name and tagline:
`node apps/site/scripts/make-images.ts`. Re-run it after changing either.

## Deploy (Netlify)

Netlify reads `netlify.toml` at the repo root: build `npm run build:site`, publish `apps/site/dist`,
function `apps/site/netlify/functions`, Node 24.

1. Push a branch and open the **Deploy Preview**. Work through `docs/COMPLIANCE.md` section 2.7
   (forms reach Netlify Forms, headers, redirects, security.txt) before merging.
2. Merge to `main` to publish.
3. **Rebuild at least once a year**: `/.well-known/security.txt` expires one year after each build.

### Environment variables (Netlify → Site settings → Environment variables)

| Name | Needed | What it does |
|---|---|---|
| `RATE_LIMIT_SALT` | Yes | Any long random string; used to hash visitor IPs for the form rate limit |
| `PUBLIC_GOOGLE_SITE_VERIFICATION` | Optional | Adds the Google Search Console `<meta>` tag (no script, no cookie) |
| `PUBLIC_BING_SITE_VERIFICATION` | Optional | Adds the Bing Webmaster `<meta>` tag |
| `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional, off | Cloudflare Turnstile on the forms. Read `docs/COMPLIANCE.md` section 2.5 first: the CSP and the Privacy Notice must change too |

The custom domain is set in `content/business.json` → `site.url`; change it there when the domain is
ready so canonical URLs, the sitemap, RSS and security.txt follow.

## Where things are

- `src/pages/`: one file per page (`/privacy/request/` is the data-rights form, `/security/` the
  disclosure policy, `rss.xml.ts`, `manifest.webmanifest.ts`, `.well-known/security.txt.ts`).
- `src/components/`, `src/layouts/Base.astro` (head tags, JSON-LD, breadcrumbs), `src/styles/`.
- `src/scripts/`: the only JavaScript (menu, currency toggle, quote builder, forms). No inline
  scripts or `style=` attributes anywhere: the Content-Security-Policy forbids them.
- `netlify/`: the form function. Field list: `src/lib/enquiry-fields.ts`.
- Design notes: `docs/DESIGN.md`. Privacy and security notes: `docs/COMPLIANCE.md`.
