# Free tiers, plan limits and pinned versions

Research date: 2026-11-22. All sources were accessed on 2026-11-22 unless a row says otherwise.
Prices are in USD unless marked INR. Vendors change limits often. Re-check before each phase.

Labels used in this file:

- **CONFIRMED**: read today on the vendor's own docs or pricing page.
- **UNCONFIRMED**: not stated on an official page, or official pages disagree. Treat as unknown.
- **PAID - needs owner approval**: costs money. Do not turn on without Amey's written OK.

This file records numbers. It does not choose new services. Any new service (for example an
email provider) needs the owner's approval first.

---

## 1. Summary table

| Service | Free limit that matters | What breaks first | Proposed upgrade trigger | Paid plan (PAID - needs owner approval) |
|---|---|---|---|---|
| Netlify (Free, credit-based) | 300 credits/month, hard limit. Production deploy = 15 credits. Bandwidth = 20 credits/GB. Compute = 10 credits/GB-hour. Web requests = 2 credits/10k. Forms = free and unlimited. Deploy Previews = 0 credits. | Production deploys and bandwidth. 20 production deploys use the whole month with zero traffic. At 0 credits **every site on the team is paused** ("Site not available") until the next cycle. Forms stop too. | Upgrade when two months in a row pass 60% of credits, or before a paying client's site is hosted on the same team (a pause would take it down). | Personal $9/month, 1,000 credits. Pro $20/month, 3,000 credits. |
| Supabase (Free) | 500 MB database, 1 GB file storage, 5 GB egress + 5 GB cached egress, 50,000 MAU, 2 active projects, 1-day logs, no backups, no PITR. | (a) Project pauses after about 7 days of low activity. (b) Built-in email: 2 emails/hour, team members only, so magic links to clients fail. (c) No backups. | Move to Pro before any real client or lead personal data is stored in Studio, and before the client-portal magic link goes live. | Pro from $25/month (includes $10/month compute credits, enough for one Micro instance). |
| Google Places API (New), India pricing | Per SKU per month. Text Search Pro 35,000. Text Search Enterprise 7,000. Place Details Essentials 70,000, Pro 35,000, Enterprise 7,000. IDs-only SKUs unlimited. | The Enterprise SKU. Asking for `websiteUri`, `nationalPhoneNumber` or `rating` makes each request Enterprise. 7,000 Enterprise requests/month (India) or 1,000 (global list). | App-side counter reaches 80% of any SKU cap in a month. | Pay as you go. India first tier: Text Search Enterprise $10.50 per 1,000; Place Details Enterprise $6.00 per 1,000. |
| Cloudflare Turnstile (Free) | Unlimited challenges. 20 widgets per account. 10 hostnames per widget. 7-day analytics. | Nothing at our volume. The 10-hostname cap matters if every preview domain must be listed. | None expected. | Enterprise: price not public. |
| Razorpay (Standard) | Not a free tier. Rs 0 setup, Rs 0 annual fee. 2% per successful domestic transaction, up to 3% international, plus 18% GST on the fee. Payment Links at no extra cost. | Nothing: you pay only when a client pays. Live mode needs KYC. | Not applicable. | Same pricing; fees only on successful payments. |
| GitHub Actions (Free personal account) | Private repos: $12/month of included compute (about 2,000 Linux 2-core minutes at $0.006/min). 500 MB artifact storage. Public repos: free. | Minutes, if Playwright + Lighthouse run on every push. Without a payment method, jobs are blocked when the allowance is used. | Usage passes 1,500 minutes in a month. | Pay as you go at $0.006/min (Linux 2-core); needs a payment method. |
| Email provider: Resend (Free) | 3,000 emails/month, 100/day, 3 custom domains (per pricing page), 30-day data retention. | 100/day. | Only if the owner approves this provider. | Pro $20/month, 50,000 emails. |
| Email provider: Brevo (Free) | 300 emails/day. "Sent with Brevo" branding on free emails. | 300/day. | Only if the owner approves this provider. | Starter about $9/month (third-party figure, UNCONFIRMED). |
| Sentry (Developer, free) | 5,000 errors, 5M spans, 50 replays, 1 GB attachments, 1 cron monitor, 1 uptime monitor, 1 user, 30-day lookback. | 5,000 errors if a bug loops. | Only if the owner approves Sentry. | Team $29/month ($26/month billed yearly). |
| Netlify Blobs | Included on Free. Objects up to 5 GB. No India region. Site-wide stores default to `us-east-2`. | Data residency, not size. | Not applicable. | Storage metering in credits: UNCONFIRMED. |
| PGlite | Open source, runs in-process. No service. | Not a hosted service. | Not applicable. | Not applicable. |

---

## 2. Conflicts with the owner's plan

These are the places where the brief (`docs/BRIEF.md`) asks for something that the free tiers do not
give, or that the vendor docs contradict.

| # | Brief asks for | What the free tier or vendor actually allows | Free alternative |
|---|---|---|---|
| C1 | "short sessions" for Studio (BRIEF.md line 133) | Supabase time-boxed sessions, inactivity timeout and single-session-per-user are **Pro and up only**. | Keep the 1-hour access-token default (shorter values: plan limit UNCONFIRMED). Add an idle sign-out in Studio. Add a server-side session-age check in functions (design needs testing). |
| C2 | "Backups with a tested restore procedure" (line 131) | Supabase Free has no backups and no PITR. Docs tell Free users to export with `supabase db dump`. Storage objects are never in DB backups. | Owner-run `supabase db dump` (or `pg_dump`) on a schedule, kept encrypted and off-site. Restore test into a scratch project or local Postgres. |
| C3 | Magic link for the client portal (line 191), email notifications | Supabase built-in SMTP: 2 emails/hour, and it refuses any address that is not a project team member. No SLA. | Custom SMTP is allowed on Free, but it needs an email provider. That is a new service: owner approval needed. |
| C4 | Automatic purge job (lines 158-159) | Supabase Free pauses after about 7 days of low activity. A paused project runs no `pg_cron` jobs. | Keep Studio local until Pro. Or run the purge from a Netlify scheduled function (all plans, 30 s limit) that also keeps the project active. |
| C5 | "prefer India region" (line 171) | Netlify Functions run in `us-east-2` (Ohio) on Free; choosing a region is Pro/Enterprise only. Netlify Forms data is stored in the US. Akismet (US) checks every form submission. Netlify Blobs has no India region. | Only Supabase can be in India (`ap-south-1` Mumbai is listed; free-plan availability UNCONFIRMED). Record every US transfer in DATA-MAP.md and COMPLIANCE.md. |
| C6 | "Use Netlify Forms plus a server-side function" (line 13) and "Forms post to a server-side function" (line 103) | Netlify does **not** document a function forwarding a submission into Netlify Forms. A Netlify staff member said a function on the form's path takes precedence over form handling. UNCONFIRMED either way. | Spike test on a Deploy Preview before building. Fallbacks in section 3.6. |
| C7 | Privacy-friendly CAPTCHA (lines 119-120) | Netlify Forms only supports reCAPTCHA v2 (Google script). It has no built-in Turnstile support. | Verify Turnstile in our own function (section 7). Do not use Netlify's reCAPTCHA. |
| C8 | "If any external script is unavoidable, use Subresource Integrity" (line 115) | Turnstile's `api.js` must be loaded from Cloudflare's exact URL and must not be proxied or cached, because it changes at the same URL. Cloudflare gives no SRI guidance. SRI is not practical. | Use a CSP nonce (Cloudflare's own advice). List Turnstile as a documented SRI exception in COMPLIANCE.md. |
| C9 | Strict security headers for everything (line 111) | Netlify custom headers apply only to static files. They do **not** apply to function or edge-function responses. Basic-auth headers and password protection are Pro only. | Every function sets its own security headers in code. |
| C10 | Erasure of form data (line 158) | Deleting a Netlify Forms submission through the API needs a personal access token. Netlify documents no scopes for these tokens. It appears to carry the user's full account access (UNCONFIRMED). | Delete in the Netlify UI by hand, or do not keep personal data in Netlify Forms at all. Do not put a personal access token in a function's environment unless the owner accepts that risk. |
| C11 | Leads "save to database" (line 186) | Google Places terms let you store `place_id` forever. Other Places content (names, addresses, phones, reviews) may not be stored outside the service. Lat/lng: 30 days at most. | Store `place_id`, our own score and our own notes. Fetch Places fields again when they are shown. Data the owner gets directly from the business is ours to store. |
| C12 | "Error monitoring configured without sending personal data" (line 140) | Sentry JavaScript SDK v11 defaults collect user info (including IP and email), cookies, headers, request bodies and query parameters. | If Sentry is approved, set every `dataCollection` key to off and add `beforeSend` scrubbing. |
| C13 | "Playwright is installed" (line 224) | Not installed in this repo. No Playwright browsers on this machine. See section 10. | Install as a pinned dev dependency in Phase 1. It can use the installed Chrome or Edge with no browser download. |
| C14 | "Pin versions" (line 73) with TypeScript | TypeScript 7.0.2 is latest, but `@astrojs/check` 0.9.12 accepts only TS 5 or 6, and `typescript-eslint` accepts below 6.1.0. | Pin TypeScript 6.0.3. |

Legacy code that these findings affect:

- `legacy/site-v1/netlify/functions/find-leads.js:56` and `:67` call the **Legacy** Places API
  (`maps.googleapis.com/maps/api/place/textsearch` and `/details`). Google says new projects can no
  longer turn on the Legacy Places API. A rebuild must use Places API (New).
- `find-leads.js:94` makes one Place Details call for every search result (up to 20, line 84). The
  fields on line 66 (`formatted_phone_number`, `website`, `rating`, `user_ratings_total`) are
  Enterprise-tier fields in the new API. One Text Search (New) call with a field mask returns up to 20
  places in a single billable request, so the rebuild can be far cheaper.
- `find-leads.js:96-123` stores name, address, phone, website and rating with no end date, in Netlify
  Blobs (`getStore`, line 12, so region `us-east-2`). This conflicts with C11 and C5.
- Netlify Blobs is also used with default region by `invoices.js:16`, `projects.js:13`,
  `leads-store.js:13`, `logo-library.js:12` and `review-templates.js:11` (all under
  `legacy/site-v1/netlify/functions/`).
- `legacy/site-v1/contact.html:108-109` is a static Netlify form (`audit-request`) with a honeypot.
  `legacy/site-v1/netlify/functions/lib/components.js:199-200` generates a `contact-request` form
  for client sites.

---

## 3. Netlify

### 3.1 Free plan and credits (CONFIRMED)

| Item | Free plan |
|---|---|
| Monthly credits | 300, hard limit. No top-up. No rollover. Never charged. |
| Production deploy | 15 credits each. Failed deploys and rollbacks: 0. |
| Deploy Previews and branch deploys | 0 credits. Unlimited Deploy Previews. |
| Compute (functions, preview server, agent runners, database) | 10 credits per GB-hour. No per-invocation charge. |
| Bandwidth | 20 credits per GB. |
| Web requests (includes function calls) | 2 credits per 10,000. |
| Netlify Forms submissions | Free and unlimited on all credit-based plans. |
| Concurrent builds | 1. |
| Team members | Owner only. |
| Analytics and log retention | 1 day (Pro: 30 days). |
| Site protection | Available, owner only. |
| Password protection | Not on Free or Personal. Pro and up. |
| Basic-auth headers | Pro and Enterprise only. |
| Custom headers | No plan limit stated. Apply to static files only, not to function or edge-function responses. |

Rough budget: 10 production deploys (150 credits) leave 150 credits, which is about 7.5 GB of
bandwidth and nothing else. Use Deploy Previews for testing; they are free.

**When credits run out (CONFIRMED):** all projects on the team are paused until the next billing
cycle. Visitors see a "Site not available" page. Web requests, form submissions and all deploys
(including Deploy Previews) stop. On Free the only fixes are to upgrade or wait. Threshold warning
emails: UNCONFIRMED (not on the pages read).

### 3.2 Functions (CONFIRMED)

| Item | Value |
|---|---|
| Synchronous timeout | 60 s, not configurable |
| Scheduled functions | All plans. 30 s limit. Run only on published deploys, not Deploy Previews. No payload. |
| Background functions | Credit-based plans including Free. 15 min. Retries after 1 and 2 minutes on error. |
| Memory | 1024 MB default. Changing memory or vCPU: credit-based Pro and Enterprise only. |
| Region | Default `cmh` (US East, Ohio). Choosing a region: Pro and Enterprise only. |
| Static egress IP | UNCONFIRMED (not documented for Free). Matters for Google API key IP restriction. |

### 3.3 Rate limiting (CONFIRMED)

- Code-based rules (`config.rateLimit` in functions and edge functions, or on redirects) work on
  **all plans**.
- Free, Starter and Personal: **2 code-based rules per project**. Pro: 5. Enterprise with HP Edge: 100.
- UI-based rules: Enterprise with HP Edge only.
- Aggregation by IP + domain: all plans. By domain only: Enterprise.
- `windowSize` is in seconds. A docs example says the maximum is 180.

Example shape from the docs: `rateLimit: { windowLimit: 100, windowSize: 60, aggregateBy: ["ip", "domain"] }`.

### 3.4 Netlify Forms (CONFIRMED unless marked)

- Detection: the build parses static HTML for `data-netlify="true"` or `netlify` on `<form>`, then adds
  a hidden `form-name` input. Form detection must be turned on in the UI (Forms > Enable form
  detection). Default for new sites: UNCONFIRMED.
- JavaScript-rendered forms need a hidden static copy of the form with the same field names.
  Netlify's knowledge base suggests a skeleton file such as `public/__forms.html`. Field names must
  match exactly, or submissions fail silently.
- AJAX submissions: URL-encoded body only (JSON not supported). Include `form-name`. The POST can go
  to any path on the site. In SSR apps a catch-all function swallows `POST /`, so post to the
  skeleton file's path.
- File uploads: one file per field, 8 MB per request, 30 s timeout. Storage cap for files: UNCONFIRMED.
- Spam: every submission is filtered by **Akismet** (spam submissions go to a separate list).
  Honeypot via `netlify-honeypot="bot-field"`. Optional reCAPTCHA v2, Netlify-provided or custom
  (`SITE_RECAPTCHA_KEY`, `SITE_RECAPTCHA_SECRET`). No other CAPTCHA is supported. Whether Akismet
  still runs when reCAPTCHA is on: UNCONFIRMED (a forum post says it is turned off).
- Data location: Netlify says submissions are kept in its "user database". A Netlify staff reply
  (2021-11-02) says form submissions are stored only in Netlify's backing stores, in the US, not on
  CDN nodes. Netlify's sub-processor list shows only US locations, and names Akismet for form spam.
  A newer official statement: UNCONFIRMED.
- Export: CSV download of verified submissions in the UI.
- Delete: in the UI, select submissions, then **Delete submission** (permanent). Deleting a form deletes
  all its submissions; uploaded files stay reachable by direct URL for about 24 hours.

### 3.5 Form-triggered functions

- Current docs: export a default object with a `formSubmitted(event)` handler. It fires when a
  submission is **verified** (passes spam checks). `event.data` holds the fields as strings. No
  submission ID or form name is documented in the payload. CONFIRMED.
- Legacy style: a function file named `submission-created.js`. Docs say file-name-based event
  functions still work, but the page shows only a deploy example. Status of the
  `submission-created` name: UNCONFIRMED.
- Netlify signs each platform event (JWS) and checks it before running the function. CONFIRMED.
- A forum user reported that `submission-created` did not fire on Deploy Preview URLs. UNCONFIRMED.

### 3.6 Can a function submit to Netlify Forms server-side?

**UNCONFIRMED.** Nothing in Netlify's docs describes it. What we know:

- Netlify docs say an AJAX POST with `form-name` can go to any path on the site.
- A Netlify staff reply (forum thread 156126) says a function on the form's path takes precedence over
  form handling, so routing a form through a function "cannot use Netlify Forms" that way.
- A function making a separate HTTPS request to its own site's public URL (for example
  `POST https://<site>/__forms.html`, URL-encoded, with `form-name`) is not covered by any doc.
  It may work, but must be tested.
- The form must still exist as static HTML (or a skeleton file) so the build registers it.

Options to test on a Deploy Preview in Phase 2 (in order):

1. Browser posts to our function. The function validates, checks Turnstile, then POSTs to the site's
   skeleton path. Check the submission appears under Verified.
2. Browser posts straight to Netlify Forms (same origin, so not a third party). A `formSubmitted`
   function then re-validates and checks the Turnstile token (valid 300 s, single use). Invalid entries
   are deleted. Weakness: bad data is stored before it is checked, and deletion needs a token (3.7).
3. Function only, no Netlify Forms storage. The function validates and writes to Supabase. This is not
   what the brief says for launch, so it needs the owner's OK.

### 3.7 Netlify API: deleting a submission (CONFIRMED unless marked)

| Item | Value |
|---|---|
| List forms | `GET /api/v1/sites/{site_id}/forms` |
| List submissions | `GET /api/v1/sites/{site_id}/submissions` or `GET /api/v1/forms/{form_id}/submissions`; add `?state=spam` for spam |
| Delete one submission | `DELETE /api/v1/submissions/{submission_id}` |
| Auth | `Authorization: Bearer <personal access token>` (User settings > Applications > Personal access tokens). Expiry date selectable. OAuth2 for public integrations. |
| Token scope | No scopes are documented. Only SAML teams are opt-in per token. The token appears to act with the user's full access to all their teams and sites. **UNCONFIRMED.** |
| Rate limit | 500 requests/minute for most calls. API deploys: 3/minute, 100/day. |
| Note | Resetting the Netlify password invalidates all personal access tokens. |

### 3.8 Netlify Blobs (CONFIRMED)

- Included in the Free plan feature list. Credit cost for storage: UNCONFIRMED.
- Limits: object up to 5 GB, key up to 600 bytes, metadata up to 2 KB, store name up to 64 bytes.
- Consistency: eventual by default (up to 60 s); strong is opt-in per store or per read.
- Regions: `ap-southeast-1`, `ap-southeast-2`, `eu-central-1`, `us-east-1`, `us-east-2`. No India
  region. Site-wide stores default to `us-east-2`. Changing region does not move data.
- Encrypted at rest and in transit.
- `netlify dev` uses a local sandbox store; production data cannot be read locally.

---

## 4. Supabase

### 4.1 Free plan (CONFIRMED from supabase.com/pricing unless marked)

| Item | Free | Pro |
|---|---|---|
| Price | $0 | from $25/month; includes $10/month compute credits |
| Database size | 500 MB per project (shared CPU, 500 MB RAM) | 8 GB disk per project |
| File storage | 1 GB; max upload 50 MB | 100 GB |
| Egress | 5 GB + 5 GB cached | 250 GB + 250 GB cached |
| Monthly active users | 50,000 | 100,000 |
| Active projects | 2 | per project compute cost |
| Inactivity pause | After 1 week of low database activity | Never paused |
| Backups | None | 7 days of daily backups |
| PITR | No | Paid add-on (Pro, Team, Enterprise) |
| API and DB log retention | 1 day | 7 days |
| Edge Function invocations | 500,000 | more |
| Realtime | 200 concurrent connections, 2M messages | more |
| Basic MFA (TOTP) | Included | Included |
| Advanced phone MFA | Not included | Paid add-on |
| Custom SMTP | Included | Included |
| Session timeouts, single session per user, leaked password protection | Not included | Included |
| Support | Community | Email |

Pause details (docs page `free-project-pausing`): inactivity is judged over the past week. A warning
email comes about one week before the pause. A paused project can be restored from the dashboard for
up to 1 year with data intact (another copy of the docs says 90 days: UNCONFIRMED which is current).

Over quota: the Free disk is a fixed size and goes **read-only at 95% disk use**. Separately, an
organisation over its quota can get a grace period, then a Fair Use restriction (API returns HTTP 402).
Exact Free behaviour: partly UNCONFIRMED (docs pages disagree).

### 4.2 Region

`ap-south-1` (South Asia, Mumbai) is on the official region list. The page does not say whether Free
projects can pick it. A community comment from 2025-09-23 said Mumbai could not create or restore
projects at that time. **Free-plan availability today: UNCONFIRMED.** Check the region dropdown when
creating the project.

### 4.3 Backups (CONFIRMED)

- Free: docs recommend regular exports with the Supabase CLI `db dump` command and off-site copies.
- Pro: last 7 days of daily backups in the dashboard. Whether they can be downloaded: not stated.
- PITR: add-on for Pro, Team and Enterprise.
- Storage objects (files) are not in database backups. Back them up separately.

### 4.4 Auth (CONFIRMED)

| Item | Value |
|---|---|
| Built-in SMTP | 2 emails/hour (can change without notice). Delivers only to project team members. No SLA. Supabase urges custom SMTP for anything else. |
| Rate limits | Sign-up/sign-in: 30 per 5 min per IP. OTP/magic link: 1 per 60 s per user. Verify: 30 per 5 min. Token refresh: 150 per 5 min. MFA challenge/verify: 15/min (not configurable). Email cap is raised only with custom SMTP or the Send Email hook. |
| Access token (JWT) | Default 1 hour. Configurable in Auth > Sessions; whether Free can change it: UNCONFIRMED. |
| Refresh tokens | Never expire, single use, 10 s reuse window; reuse outside it revokes the session. |
| Time-boxed sessions, inactivity timeout, single session per user | **Pro and up only.** |

### 4.5 MFA level in RLS (CONFIRMED)

Yes. Supabase's MFA guide gives a restrictive policy that rejects any JWT whose `aal` claim is not
`aal2`:

```sql
create policy "Require MFA"
  on table_name
  as restrictive
  to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2');
```

The guide also says to enforce MFA in the frontend, APIs and server code, not only in the database.

### 4.6 pg_cron and Vault

- Supabase Cron (`pg_cron`): docs give guidance (no more than 8 concurrent jobs, each under 10 minutes,
  any interval from 1 second to 1 year) but no plan restriction. Third-party sources say it is on all
  plans. **Free availability: UNCONFIRMED (likely yes).** Jobs do not run while a project is paused.
- Vault: encrypted secret storage inside Postgres. The key is managed by Supabase and kept outside the
  database. No plan restriction stated. **Free availability: UNCONFIRMED (likely yes).** Docs do not
  present Vault as a column-encryption tool. A community post says direct `pgsodium` use is
  discouraged: UNCONFIRMED.

### 4.7 Breaking change that affects our migrations (CONFIRMED)

Supabase changelog 45329: new tables in `public` are no longer exposed to the Data API automatically.
Default for new projects from 2026-05-30; enforced on all existing projects from 2026-10-30. Each table
now needs explicit grants, for example
`grant select, insert, update, delete on public.t to authenticated;`. Without a grant the API returns
`42501` before RLS runs. RLS is unchanged and still required. Our migrations and RLS tests must include
grants.

---

## 5. Testing RLS without Docker

### 5.1 PGlite (`@electric-sql/pglite`)

| Question | Finding | Status |
|---|---|---|
| What it is | Postgres compiled to WASM, run in-process, built on Postgres single-user mode. README limitation: "single user/connection". | CONFIRMED |
| Postgres version (0.5.x) | Not stated in the README. 0.2.x was Postgres 16.3. A third-party Rust wrapper says PGlite 0.4.4 builds use 17.5. | UNCONFIRMED |
| RLS policies enforced | Issue #274: RLS was not enforced in 0.2.8 and works from 0.2.9 (users confirmed, 2024-10-05; no maintainer reply). | UNCONFIRMED by docs; user-reported fix |
| `CREATE ROLE`, `SET ROLE` | Issue #274's test used a separate `test_user` role, which implies roles work. No official doc. | UNCONFIRMED |
| `current_setting`-based `auth.uid()` shim | Plain Postgres (`set_config`, `current_setting`) should work. No PGlite-specific doc. | UNCONFIRMED |
| Supabase objects | PGlite has no `auth` schema, no `anon` / `authenticated` / `service_role` roles, no `pg_cron`, no Vault. We must create shims. | CONFIRMED (by absence) |

Shim the tests will need (to verify with a smoke test before relying on it):

1. Create roles `anon`, `authenticated`, `service_role` (NOLOGIN).
2. Create schema `auth` with `auth.uid()` and `auth.jwt()` that read
   `current_setting('request.jwt.claims', true)::jsonb`.
3. In each test, inside a transaction: `set local role authenticated;` and
   `select set_config('request.jwt.claims', '{"sub":"<uuid>","aal":"aal2"}', true);`.
4. Never run assertions as the superuser: superusers bypass RLS. Consider `force row level security`
   so the table owner is also checked.
5. Include the explicit grants from 4.7.

Phase 1 must start with a 10-line smoke test: two users, one table, one policy, user A must read 0 of
user B's rows. If it fails, use 5.2.

Related npm packages (record only): `pglite-test` 1.19.43 ("drop-in pgsql-test getConnections backed by
an in-process PGlite instance") and `supabase-test` 3.18.13 ("Supabase defaults baked in"). A
postgresql.org news post (2026-09-22) says `supabase-test`, not `pglite-test`, supplies Supabase roles
and auth defaults. Whether `supabase-test` needs a real Postgres server: UNCONFIRMED.

### 5.2 GitHub Actions (CONFIRMED)

- Free personal account, private repos: $12/month of included compute. At $0.006/min for Linux 2-core
  that is about 2,000 minutes. Windows 2-core is $0.010/min. Public repos with standard runners: free.
- Artifact storage 500 MB; cache 10 GB per repo.
- No payment method on file: usage is blocked once the allowance is used.
- Service containers (for example `postgres` with a `pg_isready` health check) work on **Linux runners
  only**. Ubuntu runners have Docker, so a real Postgres, or the Supabase CLI local stack, can run in CI
  even though this Windows machine has no Docker.
- Self-hosted runners do not use the included allowance.

---

## 6. Google Maps Platform: Places API (New)

### 6.1 Pricing model (CONFIRMED)

Since 2025-03-01, free usage caps per SKU per month replace the old $200 monthly credit. Free usage resets
on the 1st of each month at midnight US Pacific time. Usage is summed across all projects on one billing
account.

India pricing applies automatically to accounts that are billed in India and have most usage in India.
New India-based customers are billed in INR.

| SKU | Global free cap / month | Global price per 1,000 (first tier) | India free cap / month | India price per 1,000 (first tier) |
|---|---|---|---|---|
| Text Search Essentials (IDs Only) | Unlimited | - | Unlimited | - |
| Text Search Pro | 5,000 | $32.00 | 35,000 | $9.60 |
| Text Search Enterprise | 1,000 | $35.00 | 7,000 | $10.50 |
| Text Search Enterprise + Atmosphere | 1,000 | $40.00 | 7,000 | $12.00 |
| Nearby Search Pro | 5,000 | $32.00 | 35,000 | $9.60 |
| Nearby Search Enterprise | 1,000 | $35.00 | 7,000 | $10.50 |
| Nearby Search Enterprise + Atmosphere | 1,000 | $40.00 | 7,000 | $12.00 |
| Place Details Essentials (IDs Only) | Unlimited | - | Unlimited | - |
| Place Details Essentials | 10,000 | $5.00 | 70,000 | $1.50 |
| Place Details Pro | 5,000 | $17.00 | 35,000 | $5.10 |
| Place Details Enterprise | 1,000 | $20.00 | 7,000 | $6.00 |
| Place Details Enterprise + Atmosphere | 1,000 | $25.00 | 7,000 | $7.50 |

### 6.2 Which fields trigger which SKU (CONFIRMED)

A request is billed at the highest SKU of any field in its field mask. The field mask is required.

| Field | Place Details (New) | Text Search (New) |
|---|---|---|
| `id` | Essentials (IDs Only) | Essentials (IDs Only) |
| `photos` | Essentials (IDs Only) | Pro |
| `formattedAddress`, `location`, `types` | Essentials | Pro |
| `displayName`, `businessStatus`, `googleMapsUri` | Pro | Pro |
| `websiteUri`, `nationalPhoneNumber`, `internationalPhoneNumber`, `rating`, `userRatingCount`, `regularOpeningHours`, `priceLevel` | Enterprise | Enterprise |
| `reviews` | Enterprise + Atmosphere | Enterprise + Atmosphere |

Text Search (New): endpoint `POST https://places.googleapis.com/v1/places:searchText`; 1 to 20 results per
page; at most 60 results over all pages via `nextPageToken`. Whether each page is billed as a separate
request: UNCONFIRMED (likely yes).

For a "no website" lead score we need `websiteUri`, so the lead finder is an **Enterprise** request:
7,000 searches/month free on India pricing.

### 6.3 Billing account and hard caps

- Google's setup guide assumes a Cloud project "with billing enabled". A payment method is implied but
  not stated on the Maps pages read: UNCONFIRMED. The owner must create the billing account.
- Quotas: Places API (New) has per-minute limits per API method per project. They can be lowered in
  Google Maps Platform > Quotas. When a quota is hit, requests fail. Google's general Cloud docs say
  per-day caps exist for billable APIs; whether Places API (New) exposes a per-day quota: UNCONFIRMED.
- Google says quotas limit volume per API, **not total spend**. Budget alerts only alert.
- Quotas are per method, but SKUs depend on the field mask. A quota cannot tell an Enterprise call from
  a Pro call.

No single Google setting guarantees zero charge. The safest free setup:

1. App-side hard cap: a counter table per SKU per month; the function refuses calls above, for example,
   90% of the India cap. This is the only cap we fully control.
2. Lower the per-minute (and per-day, if offered) quota on `SearchText` and `GetPlace`.
3. A budget with alerts at a small amount.
4. API key restricted to Places API (New) only and kept server-side.

### 6.4 Storing Places data (CONFIRMED from the Places policies page)

- `place_id` is exempt from caching limits and may be stored indefinitely.
- Latitude/longitude may be cached for up to 30 consecutive calendar days, then must be deleted.
- Other Google Maps content may not be pre-fetched, indexed, stored or redistributed outside the
  service, except as the Service Specific Terms allow. Google's examples include business names,
  addresses and reviews.
- Show Google Maps attribution (logo, or the text "Google Maps" where space is tight) wherever Places
  content is displayed.
- The Service Specific Terms page could not be read in full today. Exact Places clauses beyond the
  above: UNCONFIRMED.

---

## 7. Cloudflare Turnstile (CONFIRMED unless marked)

| Item | Value |
|---|---|
| Free plan | Unlimited challenges. Up to 20 widgets. 10 hostnames per widget. 7-day analytics. Pre-clearance included. Not on Free: any-hostname widgets, Ephemeral IDs, removing branding. |
| Script URL | `https://challenges.cloudflare.com/turnstile/v0/api.js` (add `?render=explicit` for explicit rendering) |
| CSP | `script-src https://challenges.cloudflare.com` and `frame-src https://challenges.cloudflare.com`. `connect-src 'self'` only for pre-clearance. Cloudflare recommends a nonce on the script tag; works with `strict-dynamic`. |
| SRI | Not mentioned by Cloudflare. Cloudflare says to load `api.js` from the exact URL and not proxy or cache it, because it is updated in place. An SRI hash would break on update. Treat SRI as not possible: UNCONFIRMED but practical conclusion. |
| Server check | `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret` and `response`; optional `remoteip`, `idempotency_key`. Reply has `success`, `error-codes`, `hostname`, `action`, `cdata`, `challenge_ts`. Server-side check is required. |
| Token | Valid 300 s. Single use. Max 2,048 characters. |
| Cookies and tracking | A Cloudflare blog post (2022-09-28, updated 2026-07-15) says Turnstile never looks for cookies or uses cookies to store information. The privacy addendum lists signals processed (IP, TLS fingerprint, User-Agent, sitekey and origin), calls them strictly necessary, and says they are not used to identify, profile or target people. Cloudflare is processor for the service and controller when improving bot detection. Retention period: not stated. A complete cookie list: UNCONFIRMED. |
| Test sitekeys | `1x00000000000000000000AA` visible pass. `2x00000000000000000000AB` visible fail. `1x00000000000000000000BB` invisible pass. `2x00000000000000000000BB` invisible fail. `3x00000000000000000000FF` forces interactive. |
| Test secrets | `1x0000000000000000000000000000000AA` pass. `2x0000000000000000000000000000000AA` fail. `3x0000000000000000000000000000000AA` "timeout-or-duplicate". Dummy token `XXXX.DUMMY.TOKEN.XXXX`. |

These test keys are public values published by Cloudflare. They are not secrets.

---

## 8. Razorpay (CONFIRMED unless marked)

| Item | Value |
|---|---|
| Setup fee / annual fee | Rs 0 / Rs 0 |
| Domestic (cards, UPI, netbanking, wallets) | 2% platform fee per successful transaction. Razorpay says UPI is MDR-free under RBI policy and its 2% is a platform fee. |
| International cards | Up to 3% per successful transaction |
| GST | 18% on Razorpay's fee, not on the transaction amount |
| Payment Links | Listed as included at no extra cost |
| Create link | `POST https://api.razorpay.com/v1/payment_links/`, HTTP Basic auth with key ID and key secret. `amount` in paise. Other fields: `currency`, `accept_partial`, `reference_id` (up to 40 chars), `expire_by` (default and max 6 months), `notify`, `callback_url` with `callback_method: get`, `notes` (up to 15 pairs). |
| Webhook events | `payment_link.paid`, `payment_link.partially_paid`, `payment_link.expired`, `payment_link.cancelled` |
| Webhook signature | Header `X-Razorpay-Signature`. HMAC-SHA256 of the **raw** request body with the webhook secret. Do not parse or re-serialise before checking. De-duplicate with the `x-razorpay-event-id` header. Retry schedule: not stated. |
| Callback signature | Verify `razorpay_signature` on the callback. The exact string that is signed for Payment Links was not on the page read: UNCONFIRMED. |
| Test mode | Available during KYC. Separate keys and separate data from live mode. Test webhooks fire for test transactions. Localhost cannot receive webhooks; use a tunnel or a Deploy Preview. Live mode needs completed KYC. |

---

## 9. Email and error monitoring (record only, no recommendation)

### 9.1 Email

| Option | Free limit | Notes | Status |
|---|---|---|---|
| Supabase built-in SMTP | 2 emails/hour; team members only; no SLA | Fine for testing only | CONFIRMED |
| Supabase custom SMTP | Allowed on Free | Needs a provider: a new service, owner approval | CONFIRMED |
| Resend | 3,000/month, 100/day, 3 domains, 30-day retention | Pro $20/month for 50,000 | CONFIRMED (pricing page) |
| Brevo | 300/day; Brevo branding on free emails; 100,000 contacts | Monthly cap and shared quota for API sends: UNCONFIRMED. Starter about $9/month: UNCONFIRMED | Daily limit CONFIRMED (help centre) |

### 9.2 Sentry

| Item | Value | Status |
|---|---|---|
| Developer plan | 5,000 errors, 5M spans, 50 replays, 1 GB attachments, 1 cron monitor, 1 uptime monitor, 1 user, 30-day lookback | CONFIRMED |
| Team plan | $29/month, or $26/month billed yearly | CONFIRMED |
| Data region | US (Iowa) or EU (Frankfurt), chosen at org creation, cannot change later. Some account metadata stays in the US. No India region. | CONFIRMED (docs page via search) |
| SDK defaults (JavaScript v11, `dataCollection`) | `userInfo` on (id, email, username, IP), `cookies` on, `httpHeaders` on, `httpBodies` all, `urlQueryParams` on, `stackFrameVariables` on. In v10 these defaults apply only when `dataCollection` is set; `sendDefaultPii` is deprecated. | CONFIRMED |
| Server-side scrubbing | On by default. Scrubs values that look like card numbers and keys containing password, secret, token, bearer. "Additional Sensitive Fields" and "Safe Fields" per project. Option to stop storing IP addresses (geo data is still derived). Plan restrictions: none stated. | CONFIRMED |
| Client-side scrubbing | `beforeSend` for errors, `beforeBreadcrumb` for breadcrumbs | CONFIRMED |
| Session Replay masking defaults | Not on the pages read | UNCONFIRMED |

---

## 10. Playwright on this machine (checked 2026-11-22)

| Check | Result |
|---|---|
| `npx --no-install playwright --version` (from repo root) | Fails. npx would need to download `playwright@1.65.1`. Playwright is not installed in this repo or globally. |
| Global npm packages | Only `netlify-cli@26.2.0`, `npm@11.14.1`, `pnpm@9.12.0`. |
| `%LOCALAPPDATA%/ms-playwright` (Playwright's browser folder) | Does not exist. No Playwright browsers are installed. |
| `%LOCALAPPDATA%/ms-playwright-go/1.57.0` | Exists. Holds a Playwright-Go driver (`node.exe` and `playwright-core` 1.57.0). No browsers. Belongs to some other tool. |
| System browsers | Google Chrome 157.0.8103.x and Microsoft Edge 157/158 are installed. |

Result: the brief's line "Playwright is installed" is not true for this repo. Playwright can be added
as a pinned dev dependency in Phase 1. It can drive the installed Chrome or Edge (`channel: 'chrome'`
or `'msedge'`) with no browser download. Nothing was installed during this research.

Also noted: the installed `netlify-cli` is 26.2.0; the current release is 27.20.1.

---

## 11. Pinned versions

Rule: the newest stable version released on or before 2026-11-08 (14 days before today). Data from
`npm view <pkg> version` and `npm view <pkg> time --json`, run 2026-11-22. "Latest" is the npm
`latest` tag today.

| Package | Pin | Release date | Latest today (date) | Source / notes |
|---|---|---|---|---|
| astro | 7.4.7 | 2026-11-05 | 7.4.13 (2026-11-18) | npm. Needs Node >= 22.23.4 (machine has 24.19.0). Depends on vite ^8.3.5. |
| @astrojs/sitemap | 3.7.4 | 2026-08-31 | 3.7.6 (2026-11-18) | npm |
| @astrojs/check | 0.9.12 | 2026-10-21 | 0.9.12 | npm. Peer: typescript ^5 or ^6. |
| typescript | **6.0.3** | 2026-04-16 | 7.0.2 (2026-07-08) | npm. 7.x is outside the peer ranges of @astrojs/check and typescript-eslint. |
| vite | 8.3.6 | 2026-11-05 | 8.3.8 (2026-11-11) | npm |
| react | 19.3.1 | 2026-10-14 | 19.3.1 | npm |
| react-dom | 19.3.1 | 2026-10-14 | 19.3.1 | npm |
| @types/react, @types/react-dom | 19.3.0 | 2026-09-09 | 19.3.0 | npm |
| @vitejs/plugin-react | 6.2.1 | 2026-11-02 | 6.3.0 (2026-11-09) | npm. Peer: vite ^8. |
| @supabase/supabase-js | 2.119.0 | 2026-11-04 | 2.119.2 (2026-11-19) | npm |
| supabase (CLI) | 2.122.1 or 3.0.0 | 2026-11-02 (both) | 3.2.0 (2026-11-16) | npm. 3.0.0 is a new major released the same day as the last 2.x. Owner/architect to choose. Local stack needs Docker. |
| zod | 4.6.7 | 2026-10-12 | 4.6.7 | npm |
| @playwright/test | 1.65.0 | 2026-11-05 | 1.65.1 (2026-11-13) | npm |
| playwright | 1.65.0 | 2026-11-05 | 1.65.1 (2026-11-13) | npm |
| @axe-core/playwright | 4.14.0 | 2026-10-15 | 4.14.0 | npm. Needs Node >= 22.12.0. |
| lighthouse | 13.6.0 | 2026-10-27 | 13.6.0 | npm |
| vitest | 5.1.0 | 2026-11-02 | 5.1.1 (2026-11-18) | npm. Peer: vite ^6.4, ^7 or ^8. Node ^22.12, ^24 or >= 26. |
| @electric-sql/pglite | 0.5.15 | 2026-11-03 | 0.5.17 (2026-11-19) | npm. Pre-1.0: minor versions may break. |
| @netlify/functions | 6.1.1 | 2026-11-06 | 6.1.1 | npm |
| @netlify/edge-functions | 4.0.4 | 2026-11-06 | 4.0.4 | npm |
| @netlify/blobs | 11.1.8 | 2026-11-06 | 11.1.9 (2026-11-09) | npm. Legacy code uses ^8.0.0 (`legacy/site-v1/netlify/functions/package.json:5`). |
| netlify-cli | 27.16.2 | 2026-11-02 | 27.20.1 (2026-11-19) | npm. Installed: 26.2.0. |
| eslint | 10.14.0 | 2026-10-30 | 10.15.0 (2026-11-13) | npm |
| @eslint/js | 10.0.1 | 2026-02-06 | 10.0.1 | npm |
| typescript-eslint | 8.72.1 | 2026-10-26 | 8.73.0 (2026-11-16) | npm. Peer: typescript >= 4.8.4 < 6.1.0; eslint ^8.57, ^9 or ^10. |
| eslint-plugin-astro | 3.2.1 | 2026-09-17 | 3.2.1 | npm |
| prettier | 3.9.10 | 2026-10-10 | 3.10.1 (2026-11-12) | npm |
| prettier-plugin-astro | 1.1.2 | 2026-10-23 | 1.1.2 | npm |
| @fontsource-variable/inter | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/bricolage-grotesque | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/fraunces | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/instrument-sans | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/geist | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/noto-sans-devanagari | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| @fontsource-variable/mukta | does not exist | - | - | npm 404. Mukta has no variable package. |
| @fontsource/mukta (static weights) | 5.3.0 | 2026-07-19 | 5.3.0 | npm |
| qrcode | 1.5.4 | 2024-08-05 | 1.5.4 | npm. No release in over 2 years. |
| @types/qrcode | 1.5.6 | 2025-10-24 | 1.5.6 | npm |
| pdf-lib | 1.17.1 | 2021-11-06 | 1.17.1 | npm. No release in 5 years; maintenance status UNCONFIRMED. |
| @marsidev/react-turnstile | 1.6.3 | 2026-10-21 | 1.6.3 | npm. Optional; record only. |
| razorpay (Node SDK) | 2.9.8 | 2026-07-15 | 2.9.8 | npm. Optional; plain `fetch` also works. |
| @sentry/browser, @sentry/react, @sentry/astro | 11.11.0 | 2026-11-05 | 11.16.0 (2026-11-20) | npm. Only if the owner approves Sentry. |

---

## 12. Sources (all accessed 2026-11-22)

Netlify

- Pricing: https://www.netlify.com/pricing/
- Pro vs Free: https://www.netlify.com/pricing/pro-vs-free.md
- Credit-based plans: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- How credits work: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/
- Paused projects: https://docs.netlify.com/manage/accounts-and-billing/billing/resume-paused-projects/
- Functions configuration (region, timeouts, memory): https://docs.netlify.com/build/functions/configuration/
- Functions usage and billing: https://docs.netlify.com/build/functions/usage-and-billing/
- Background functions: https://docs.netlify.com/build/functions/background-functions/
- Scheduled functions: https://docs.netlify.com/build/functions/scheduled-functions/
- Event-triggered functions: https://docs.netlify.com/build/functions/trigger-on-events/
- Rate limiting: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
- Custom headers: https://docs.netlify.com/manage/routing/headers/
- Forms setup: https://docs.netlify.com/manage/forms/setup/
- Forms spam filters: https://docs.netlify.com/manage/forms/spam-filters/
- Form submissions: https://docs.netlify.com/manage/forms/submissions/
- API guide (forms endpoints, tokens, rate limits): https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/
- Netlify Blobs: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Knowledge base, forms without a backend: https://www.netlify.com/knowledge-base/how-to-handle-form-submissions-on-netlify-without-a-backend/
- Forum, function vs Forms: https://answers.netlify.com/t/submissions-vanishing-despite-successful-ajax-fetch-to-netlify-function/156126
- Forum, Forms data location: https://answers.netlify.com/t/netlify-forms-data-center-location/24588
- Sub-processors: https://www.netlify.com/legal/subprocessors/ (seen in search results only)

Supabase

- Pricing: https://supabase.com/pricing
- Project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Regions: https://supabase.com/docs/guides/platform/regions
- Mumbai capacity comment (2025-09-23): https://github.com/orgs/supabase/discussions/38950
- Backups: https://supabase.com/docs/guides/platform/backups
- Custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
- Sessions: https://supabase.com/docs/guides/auth/sessions
- MFA: https://supabase.com/docs/guides/auth/auth-mfa
- Cron: https://supabase.com/docs/guides/cron
- Vault: https://supabase.com/docs/guides/database/vault
- Logs: https://supabase.com/docs/guides/platform/logs
- Disk size and read-only mode: https://supabase.com/docs/guides/platform/database-size (seen in search results)
- Data API grants change: https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically

PGlite and CI

- PGlite docs: https://pglite.dev/docs/
- PGlite README: `npm view @electric-sql/pglite@0.5.15 readme`
- PGlite issue #274 (RLS): https://github.com/electric-sql/pglite/issues/274
- pgsql-test news (2026-09-22): https://www.postgresql.org/about/news/pgsql-test-postgres-3380/
- GitHub Actions billing: https://docs.github.com/en/billing/concepts/product-billing/github-actions
- Postgres service containers: https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers

Google Maps Platform

- Global pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- India pricing: https://developers.google.com/maps/billing-and-pricing/pricing-india
- India pricing FAQ: https://developers.google.com/maps/billing-and-pricing/india
- Billing overview: https://developers.google.com/maps/billing-and-pricing/overview
- Data fields and SKUs: https://developers.google.com/maps/documentation/places/web-service/data-fields
- Usage and billing (quotas): https://developers.google.com/maps/documentation/places/web-service/usage-and-billing
- Text Search (New): https://developers.google.com/maps/documentation/places/web-service/text-search
- Policies (caching, attribution): https://developers.google.com/maps/documentation/places/web-service/policies
- API key setup: https://developers.google.com/maps/documentation/places/web-service/get-api-key
- Capping API usage: https://docs.cloud.google.com/apis/docs/capping-api-usage
- Legacy products: https://developers.google.com/maps/legacy (seen in search results)
- Service Specific Terms: https://cloud.google.com/maps-platform/terms/maps-service-terms (page did not render; not read)

Cloudflare Turnstile

- Plans: https://developers.cloudflare.com/turnstile/plans/
- CSP: https://developers.cloudflare.com/turnstile/reference/content-security-policy/
- Client-side rendering: https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
- Server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- Testing keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
- Privacy addendum: https://www.cloudflare.com/turnstile-privacy-policy/
- Launch blog (cookies statement): https://blog.cloudflare.com/turnstile-private-captcha-alternative/

Razorpay

- Pricing: https://razorpay.com/pricing/
- Create Payment Link: https://razorpay.com/docs/api/payments/payment-links/create-standard/
- Payment Links webhooks: https://razorpay.com/docs/webhooks/payment-links/
- Webhook validation: https://razorpay.com/docs/webhooks/validate-test/
- Test and live modes: https://razorpay.com/docs/payments/dashboard/test-live-modes/ (seen in search results)

Email and monitoring

- Resend pricing: https://resend.com/pricing
- Brevo free plan limits: https://help.brevo.com/hc/en-us/articles/208580669 (seen in search results)
- Sentry pricing: https://sentry.io/pricing/
- Sentry SDK options: https://docs.sentry.io/platforms/javascript/configuration/options/
- Sentry server-side scrubbing: https://docs.sentry.io/security-legal-pii/scrubbing/server-side-scrubbing/
- Sentry sensitive data: https://docs.sentry.io/platforms/javascript/data-management/sensitive-data/
- Sentry data storage location: https://docs.sentry.io/organization/data-storage-location/ (seen in search results)
