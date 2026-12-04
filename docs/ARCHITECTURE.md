# Architecture

Date: 2026-12-04. Decision record for the A&A Creations rebuild. Owner approved the "sell-ready kit
plus complete Studio" scope (`docs/DECISIONS.md` S-1 to S-3).

## Layout (npm workspaces monorepo)

```
content/              Single source of truth (JSON): business.json, pricing.json, industries.json
packages/core/        Shared TypeScript: content loaders and types, pricing estimator, margin maths,
                      INR/words, quote and invoice maths (GST), WhatsApp links, escaping
packages/sitegen/     Client-site generator: ClientSiteSpec JSON -> static site folder or zip.
                      Vertical presets for jewellers, clinics, shops, restaurants, salons, home
                      services, professional services and education. WhatsApp catalogue module.
demos/                Fictional demo client specs (clearly labelled "Demo") built into the public site
apps/site/            Public agency website (Astro, static output) + one Netlify Function for forms
apps/studio/          Studio: private dashboard. React (Vite) UI + Node server + SQLite, local only
docs/                 Brief, audit, decisions, design, data map, compliance, runbooks
legacy/site-v1/       The old site and tools, kept read-only as the content source
tests/e2e/            Playwright checks for the site, demos and Studio (360 px and 1280 px)
```

## Stack and why

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript 6.0.3 everywhere | One language. Node 24 runs `.ts` files directly (type stripping), so the server and CLIs need no build step. Only erasable syntax is allowed (no enums, namespaces or parameter properties). |
| Public site | Astro 7.4.7, static output | Fast pages with no client JavaScript by default, content from JSON, good SEO control. |
| Forms | Netlify Function (`/api/enquiry`) that validates, checks the honeypot and a time trap, writes the consent fields, then submits to Netlify Forms | Free on Netlify. The browser never posts to a third party. Submissions arrive by email notification and as a CSV export that Studio imports. |
| Studio UI | React 19 + Vite 8 | The owner knows React. |
| Studio server | Node 24 `node:http` + `node:sqlite` | Zero extra services or cost. One database file the owner can back up. |
| Client sites | Plain static HTML/CSS/JS from `@aa/sitegen` | Clients own a simple folder that runs anywhere (Netlify, Cloudflare Pages, any host). No framework lock-in. |
| Tests | Vitest 5 (units), Playwright 1.65 with the installed Chrome (screens, accessibility via axe) | Free, local. |

Pinned versions come from `docs/research/FREE-TIER-AND-STACK.md` §11.

## Data flow

- **Business details**: `content/business.json` holds only public facts. Studio → Business profile
  edits it (public fields) and keeps private ones (bank details, street address) in the Studio
  database only. The site, invoices and legal pages all read the same values.
- **Prices**: `content/pricing.json` feeds the pricing page, the quote estimator, Studio quotes and
  invoices and the margin calculator.
- **Enquiries**: site form → `/api/enquiry` → Netlify Forms (email notification to the A&A Gmail)
  → owner exports CSV → Studio → Leads → Import. Consent fields travel with each row.
- **Client sites**: Studio → Site generator (or `npm run sitegen -- path/to/spec.json`) →
  `@aa/sitegen` → folder + zip in `studio-data/sites/<slug>/`.

## Security model

- **Public site**: static files, strict headers in `netlify.toml` (CSP without `unsafe-inline` for
  scripts, HSTS, nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors 'none', COOP).
  Self-hosted fonts, no third-party scripts, no cookies. Internal URLs are never listed in
  `robots.txt`.
- **Studio**: listens on 127.0.0.1 only. First run creates the owner account: password (scrypt)
  plus mandatory TOTP (authenticator app). Sessions are HttpOnly, SameSite=Strict cookies with an
  idle timeout. Every API route checks the session on the server. Mutating requests need a custom
  header and a same-origin `Origin`. Inputs are validated on the server; output is escaped.
  An append-only audit log records sign-ins, exports, deletions and admin actions (SQLite triggers
  block UPDATE and DELETE on it).
- **Website audit tool**: blocks private, loopback and link-local addresses after DNS lookup,
  caps time and size, reads `robots.txt` first, and only fetches http(s).
- **Secrets** only in `.env` (git-ignored); `.env.example` documents each one. The public repo
  never contains client data: `studio-data/` and `clients/` are git-ignored.

## Hosting and upgrade triggers (all free today)

| Service | Used for | Upgrade trigger |
|---|---|---|
| Netlify Free | Public site + `/api/enquiry` | Two months in a row above 60% of the 300 monthly credits, or before hosting a paying client's site on the same team. |
| Client sites | Each client's own free Netlify or Cloudflare Pages account (they own it) | Not needed: keeps A&A's credits separate from client traffic. |
| Studio | Owner's PC | Moving online needs Supabase Pro (backups, no pausing) before any real personal data is stored. |
| Google Places (optional lead finder) | Studio → Leads → Find | Needs a Google Cloud billing account (owner decision). Off unless `GOOGLE_PLACES_API_KEY` is set. |

## Going online later (when Studio must work from a phone)

1. Create a Supabase project in `ap-south-1` on Pro.
2. Port the SQLite tables in `apps/studio/server/db.ts` to Postgres with RLS (owner-only policies).
3. Replace the local password/TOTP with Supabase Auth + TOTP MFA.
4. Deploy the Studio UI behind Netlify with server-side JWT checks in every function.
Until then Studio stays local, which is the cheapest and safest option for one person.
