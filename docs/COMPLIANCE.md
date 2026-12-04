# Compliance: the public site (apps/site)

**Engineering notes, not legal advice.** This file explains what the public website and its one
Netlify Function actually do with personal data and security, where each control lives in the code,
and what the owner must still do or verify. A lawyer has not reviewed any of it. The legal position
(dates, sections, sources) comes from `docs/research/DPDP-RULES.md` (accessed 2026-11-22); read that
note for citations. The "Needs legal review" list at the end is the short version for a lawyer.

Scope: `apps/site/**` (pages, forms, the `/api/enquiry` function), `netlify.toml`. Studio, the
compliance centre, purge jobs and client handover packs are separate workstreams and are only
referenced here. The business-wide security programme is in `docs/security/` (ISMS, risk register,
Statement of Applicability); section 7 below maps only this site's technical controls.

## 1. Where the law stands (summary)

- **Today (December 2026):** the IT Act 2000 s.43A and the SPDI Rules 2011 apply, plus the CERT-In
  Directions of 28 April 2022. SPDI rule 4 needs a published privacy policy; rule 5(9) needs a named
  Grievance Officer who resolves complaints within one month.
- **From 13 May 2027:** the main duties of the Digital Personal Data Protection Act 2023 and the DPDP
  Rules 2025 start (notice, consent, security safeguards, breach intimation, retention and erasure,
  rights, grievance redressal within 90 days at most, children, processors). Complaints to the Data
  Protection Board start then as well.
- The site is built to the 2027 standard now, so nothing has to change on that date except the
  Board complaint link (TODO in `apps/site/src/copy/en/cookies-grievance.ts`).
- The site never claims to be "DPDP compliant", "ISO certified", "ISO compliant" or "fully secure";
  the end-to-end tests fail if any of those phrases appears in the built site.

## 2. The form pipeline

```
Browser forms: /contact/ and /audit/ (enquiries), /privacy/request/ (data-rights requests)
  │  POST application/x-www-form-urlencoded (fetch with Accept: application/json, or a plain form post)
  ▼
Netlify Function  /api/enquiry      apps/site/netlify/functions/enquiry.ts → netlify/lib/enquiry.ts
  │  method, content type, size, origin, rate limit, honeypot, fill time, (Turnstile), validation,
  │  prohibited-data scan, consent record
  ▼
Netlify Forms, form "enquiry"       POST `${URL}/` with form-name=enquiry and the 13 fields below
  │
  ▼
Owner: Netlify UI (and Gmail, if form notifications are switched on). Studio imports the CSV export.
```

- **With JavaScript:** the form is sent with `fetch()`. The function answers JSON
  (`{ ok: true, redirect: "/thanks/" }`, or `{ ok: false, message, errors: { field: message } }`) and
  the page shows the errors inline. Data-rights requests redirect to `/privacy/request/received/`.
- **Without JavaScript:** the browser posts the form normally. The function answers `303` to the
  success page, or `303` to `/enquiry-error/` (a page that lists the common reasons) when it rejects
  the submission. Browser validation (`required`, `maxlength`, `type=email`) still runs.
- The function never fetches the website link it receives and never sends email itself.
- Enquiries and data-rights requests share one Netlify form so there is one CSV and one import path;
  the `form` column tells them apart.

### 2.1 Stored fields (Netlify Forms "enquiry" = Studio CSV columns)

Exact names and order: `name, phone, email, business, website, message, form, request_type,
consent_service, consent_marketing, notice_version, submitted_at, source_page`. Defined once in
`apps/site/src/lib/enquiry-fields.ts` and used by the hidden form definition
(`src/components/NetlifyFormDefinition.astro`, on `/contact/`) and by the function. **Studio's CSV
import must accept the `request_type` column and the value `n/a` in the consent columns.**

| Field | Source | Rule applied by the function |
|---|---|---|
| `name` | Visitor | Required, 2 to 80 characters; control and bidi-override characters removed. Optional only for a `withdraw-consent` request |
| `phone` | Visitor | Optional, but phone or email is required. Up to 20 characters of digits, spaces, `+ ( ) - .`; stored as E.164 (`+919876543210`). Bare 10-digit numbers are treated as Indian |
| `email` | Visitor | Optional (see phone). Up to 254 characters, syntax check, domain lower-cased |
| `business` | Visitor | Up to 120 characters; required on the audit form |
| `website` | Visitor | Up to 300 characters; required on the audit form. `@handle` becomes an Instagram URL, a bare domain gets `https://`. Only http(s), no credentials, no port, a real-looking host name. Never fetched |
| `message` | Visitor | Up to 2,000 characters; required (5+) on the contact form and for `correction`, `nominate` and `grievance` requests. The quote builder's summary arrives here as text |
| `form` | Hidden input | `audit`, `contact` or `data-request` (the purpose) |
| `request_type` | Radio buttons (`/privacy/request/`) or hidden input (withdraw form) | Empty for enquiries. For `form=data-request` one of `access`, `correction`, `erasure`, `withdraw-consent`, `nominate`, `grievance`; anything else is refused (422) |
| `consent_service` | Checkbox (required, unticked by default) | Enquiries: must be ticked, stored as `yes`. Data-rights requests: `n/a` (handled because the law requires it, not on consent) |
| `consent_marketing` | Checkbox (optional, unticked by default) | Enquiries: `yes` if ticked, otherwise `no`. Data-rights requests: `n/a` |
| `notice_version` | Hidden input | Must equal `business.notices.privacyNoticeVersion`, otherwise the submission is refused (409) and the visitor is asked to reload, so nobody consents to a notice they did not see |
| `submitted_at` | Function | ISO 8601 UTC timestamp |
| `source_page` | Hidden input | Path of the page the form was on (`/contact/`, `/audit/`, `/privacy/request/`); anything else becomes `/` |

**Not stored:** `bot-field` (honeypot), `started_at` (fill-time trap), `cf-turnstile-response`, any
other posted field. The visitor's IP address is used only, hashed with a salt, for the in-memory rate
limit and is never stored or logged by our code. Netlify itself may record request metadata with each
form submission; because the function posts the submission, Netlify should see the function's request,
not the visitor's (unverified, check on the Deploy Preview).

### 2.2 Consent capture

- Two separate checkboxes on the enquiry forms, both unticked by default:
  1. Service consent (required): "I am 18 or older, and I agree that A&A Creations may use these
     details to reply to my enquiry and prepare my audit or quote, as described in the Privacy Notice
     (version …)". The age declaration is folded into this label, with a help line for under-18s.
  2. Marketing (optional): tips and offers by email or WhatsApp, can stop at any time.
- The short notice beside every form (`copy/en/common.ts`, `formNotice`) says what we use the details
  for, the retention period, that Netlify (US) stores them, and how to withdraw. It links the full
  Privacy Notice and the Grievance page.
- The consent record is the submission itself: purpose (`form`), channel (`source_page`, web),
  `consent_service`, `consent_marketing`, `notice_version`, `submitted_at`.
- **Withdrawal is as easy as giving consent:** `/privacy/request/#withdraw` is a one-step form (email
  or phone, one button, no name, no reason) that sends a `withdraw-consent` request. Email, WhatsApp
  and replying "stop" to a marketing message also work. The Privacy Notice, the footer ("Your data
  rights") and the Grievance page link to it.

### 2.3 Data-rights requests (`/privacy/request/`)

DPDP ss.11 to 14 (access, correction and erasure, grievance, nomination) and s.6(4) (withdrawal).

- **The page:** a one-step "stop marketing messages" form at the top, then the full request form
  (six request types as radio buttons, name, email or phone, details), then email and WhatsApp
  alternatives. `?type=<request_type>` preselects a type (the Grievance page links
  `?type=grievance`). Details become required in the browser for correction, nomination and
  grievance, matching the server rule.
- **No ID documents.** The form says so; the prohibited-data scan refuses PAN, Aadhaar, IFSC and card
  numbers in the details box as for enquiries. Identity is confirmed by replying to the email or phone
  number already held.
- **Never silently dropped for speed.** The fill-time trap does not apply to `form=data-request` (an
  autofilled one-field withdrawal can be quicker than a person typing). The honeypot, origin check and
  rate limit still apply.
- **Success page:** `/privacy/request/received/` (noindex, not in the sitemap) repeats the timeline:
  acknowledge within `business.grievance.acknowledgeWithinDays` days, respond within
  `business.grievance.resolveWithinDays` days.
- **Owner's task per request type** (until Studio automates it):

| `request_type` | What the owner does |
|---|---|
| `access` | Reply with a summary of what is held (Netlify submissions, Gmail, WhatsApp chat, Studio records) and why |
| `correction` | Correct it in Studio and Netlify (or delete and re-record), confirm by reply |
| `erasure` | Delete the Netlify submissions, Gmail copies and Studio records, except what tax law requires (invoices); confirm by reply |
| `withdraw-consent` | Stop marketing to that contact the same day; mark it in Studio; delete marketing-only data within 7 days (`docs/DATA-MAP.md` RT-ENQ) |
| `nominate` | Record the nominee against the person in Studio; confirm by reply |
| `grievance` | Handle under the Grievance Redressal page and `business.grievance` timelines |

The request itself (the Netlify submission) is the record that the request was made and is kept
with the enquiry records.

### 2.4 Spam and abuse controls

| Control | Detail |
|---|---|
| Method / type / size | POST only (405); `application/x-www-form-urlencoded` only (415); body at most 16 KB (413) |
| Same-site check | `Origin` must be the site (`URL`, `DEPLOY_PRIME_URL`, `DEPLOY_URL`, `business.site.url` or the request's own origin); `Sec-Fetch-Site` must be `same-origin` when present (403) |
| Honeypot | Hidden `bot-field`. Filled → fake success, nothing stored |
| Minimum fill time | Enquiries only. `started_at` set by the page script; under 2.5 s → fake success, nothing stored. Absent (no JS) is allowed |
| Rate limit | 5 attempts per 10 minutes per hashed IP (429 with `Retry-After`). **Best effort only:** counters live in the memory of one function instance and reset on every cold start; parallel instances do not share them. Good enough to slow casual abuse, not a guarantee |
| Prohibited data | Refuses (422) a name, business name or message that contains a PAN, an IFSC code, a 12-digit number passing the Aadhaar (Verhoeff) check, or a 13 to 19 digit number passing the card (Luhn) check (`docs/DATA-MAP.md` §5). Phone-number-shaped digits are ignored |
| Cloudflare Turnstile | Optional, **off by default** (see 2.5) |
| Netlify Forms spam filter | Netlify may score submissions with Akismet (unverified). Check the "Spam" tab while testing, and check it for data-rights requests every week |

### 2.5 Turning on Cloudflare Turnstile (optional)

Off by default, so the CSP stays strict and no third party is contacted. To turn it on:

1. Create a Turnstile widget in Cloudflare for the site's domain.
2. In Netlify site settings set `PUBLIC_TURNSTILE_SITE_KEY` (build time; the form then renders the
   widget and loads Cloudflare's script) and `TURNSTILE_SECRET_KEY` (function runtime; the function
   then requires and verifies a token).
3. **Before deploying**, change the CSP in `netlify.toml`: add `https://challenges.cloudflare.com` to
   `script-src` and add `frame-src https://challenges.cloudflare.com`. Without this the widget is
   blocked and every submission fails with 403.
4. Update the Privacy Notice and Cookie Policy (Cloudflare becomes a processor and may set its own
   storage), bump the notice versions in `content/business.json`, and rebuild.

Note: the data-request forms do not render the widget today; with Turnstile on, they would be refused.
Add the widget to `DataRequestForm.astro` and `WithdrawForm.astro` in the same change.

### 2.6 Logging

One JSON line per request, allow-listed keys only: `ts, fn, outcome, status, error_codes,
duration_ms`. No names, emails, phone numbers, messages, website links, IPs or user agents. The unit
tests assert this (`apps/site/test/enquiry.test.ts`, "never logs personal data").

### 2.7 Must be verified on a Deploy Preview (not testable locally)

1. **Forwarding from the function to Netlify Forms.** Netlify documents AJAX posts of
   `form-name=…` to the site, and detects the form from the hidden definition on `/contact/`. A
   server-side post from a function has not been verified. On the Deploy Preview: check Forms lists
   "enquiry" with all 13 fields; send a test enquiry with and without JS, and a test data-rights
   request; confirm each appears with every column filled (and not in Spam); confirm `URL` is set
   inside the function (if not, the function falls back to the request origin).
2. `/api/enquiry` answers (POST) and `/.netlify/functions/enquiry` is not reachable; none of the
   legacy function names (`find-leads`, `invoices`, `projects`, …) exist.
3. Headers: `curl -sI https://<preview>/`, `/_astro/<file>`, `/demos/jeweller/` show the CSP, HSTS,
   CORP, `X-Robots-Tag: noindex` on demos, and the immutable cache on `/_astro/*`. On `/demos/*`
   confirm the CSP header carries **both** policies joined by a comma (site policy, then the demo
   policy) and that no other header is doubled. If Netlify instead sends only one policy, check it is
   the demo one; if it sends only the site one, the demos still work (they also carry a meta CSP).
4. `/.well-known/security.txt` is served as `text/plain` (Netlify serves dot-folders, but confirm),
   and `/manifest.webmanifest` as `application/manifest+json`.
5. Redirects: old `.html` URLs return 301 to the clean URLs; `/index.html` → `/` does not loop; old
   internal tool URLs (`/leads-tool.html`, `/tools/…`) return 404.

**Fallback if forwarding does not work:** let the forms post straight to Netlify Forms. In
`src/components/EnquiryForm.astro` (and the two data-request forms) give the `<form>`
`name="enquiry"`, `data-netlify="true"`, `netlify-honeypot="bot-field"` and `action="/thanks/"`, and
add a hidden `form-name=enquiry`; in `src/scripts/site.ts` post the fetch to `/` instead of
`/api/enquiry`. Field names already match, so the CSV columns stay the same, except that
`submitted_at` comes from Netlify's own timestamp and unticked or absent boxes are blank instead of
`no` or `n/a`. What is lost: server-side validation, the prohibited-data scan, the notice-version
check and the rate limit (browser validation still runs).

## 3. Security headers and the no-inline rule

Set in `netlify.toml` for every path (`/*`, demos included):

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (no `preload` until a custom domain is settled) |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` (older browsers; CSP `frame-ancestors` covers the rest) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()` (Chrome may log that `interest-cohort` is unrecognised; harmless) |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` (other sites cannot embed our files; link previews are fetched server-side and are not affected) |

- `/_astro/*` (content-hashed JS, CSS, fonts): `Cache-Control: public, max-age=31536000, immutable`.
- `/demos/*` (generated by `@aa/sitegen`, see `npm run demos`): `X-Robots-Tag: noindex`, left out of
  the sitemap, and the generator's own stricter CSP: `default-src 'none'; script-src 'self';
  style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none';
  form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests`. Netlify applies every
  matching rule, so demos also get all the `/*` headers above; the two CSPs arrive joined by a comma,
  browsers enforce both, and the effective policy is the stricter demo one. The other security headers
  are deliberately **not** repeated under `/demos/*` (a doubled value such as `DENY, DENY` is ignored
  by browsers). The demo pages also carry the policy in a `<meta>` tag. The site's e2e suite loads the
  demos under the combined policy; their own suite is `tests/e2e/demos.config.ts`.
- The function sets its own headers on every response: `no-store`, `nosniff`, a `default-src 'none'`
  CSP, `X-Frame-Options: DENY`, HSTS, Referrer-Policy, Permissions-Policy, COOP and CORP.
- **No inline code.** Astro is configured not to inline scripts or stylesheets
  (`apps/site/astro.config.mjs`), Markdown code highlighting is off (it would add `style=`), and the
  site never uses `style=` attributes. The only inline `<script>` blocks are
  `type="application/ld+json"` data blocks, which the CSP does not block. The end-to-end tests fail if
  any page in `dist` gains an inline script or a `style=` attribute, and they load every page under
  the production CSP to catch violations.
- Fonts are self-hosted (`@fontsource-variable/*`), so pages make no third-party requests.
- Internal pricing figures (`pricing.internal`, hours) are stripped from the copy of
  `content/pricing.json` that ships to browsers (Vite plugin in `astro.config.mjs`; checked by the
  e2e tests).
- **Responsible disclosure:** `/security/` explains how to report a vulnerability, the scope, the
  rules for researchers and what we promise. `/.well-known/security.txt` (RFC 9116) is generated at
  build time with `Contact:` (the business email from `content/business.json`), `Expires:` one year
  after the build, `Preferred-Languages: en, hi`, `Policy:` and `Canonical:`. **The site must be
  rebuilt and redeployed at least once a year** or the file expires.
- **Search-engine verification** tags are added only when `PUBLIC_GOOGLE_SITE_VERIFICATION` or
  `PUBLIC_BING_SITE_VERIFICATION` is set at build time. They are `<meta>` tags, not scripts, and set
  no cookies.

## 4. Cookies and browser storage

The site sets **no cookies**, runs **no analytics** and loads **nothing from third parties**. Two
`localStorage` items support features the visitor uses, so they are essential and need no consent
banner (listed on `/cookies/`):

| Key | Holds | Set when | Cleared |
|---|---|---|---|
| `aa:currency` | `INR` or `USD` | The visitor uses the currency toggle on `/pricing/` | By the visitor (browser settings) |
| `aa:quote` | Text summary of an estimate | The visitor clicks "Send this as an enquiry" in the quote builder | After a successful send, on `/thanks/`, or by the visitor |

Neither contains a name or contact detail, and neither is sent anywhere unless the visitor submits
the form with the text in the message box. The web app manifest does not install a service worker
and stores nothing.

## 5. Third parties

| Who | Why | When | Data |
|---|---|---|---|
| Netlify, Inc. (US) | Hosting, function, Forms | Every visit; every form | Request logs; form fields (section 2.1). Region not published: treat as US |
| Akismet / Automattic (US), via Netlify Forms | Spam scoring (unverified) | Every form | Submission content |
| Google (Gmail) | Form notification emails, if the owner turns them on | Every form | Full submission content |
| Meta (WhatsApp) | Chat | Only when the visitor taps a WhatsApp link | Whatever the visitor sends |
| Cloudflare | Turnstile | Only if switched on (section 2.5) | Browser signals, IP |

All of these are named in the Privacy Notice (`copy/en/privacy.ts`, "sharing" and "where").

## 6. Control map (law)

| Requirement | How the site meets it | Where | Owner's operational task |
|---|---|---|---|
| Privacy policy published (SPDI r.4); notice at collection (DPDP s.5, r.3) | Full Privacy Notice with version and date; short notice beside every form | `/privacy/`, `copy/en/privacy.ts`, `copy/en/common.ts` `formNotice`, `EnquiryForm.astro`, `DataRequestForm.astro` | Re-read before launch; bump `business.notices.*` on every change |
| Specific, separate, unticked consent (s.6) | Service consent and marketing consent as two unticked boxes; server refuses without service consent | `EnquiryForm.astro`, `netlify/lib/enquiry.ts` `validateEnquiry` | None |
| Consent record | `consent_*`, `notice_version`, `submitted_at`, `form`, `source_page` stored with each submission | Section 2.1 | Keep the Netlify export with the enquiry |
| Withdrawal as easy as consent (s.6(4)) | One-step form (email or phone, one button); also email, WhatsApp or "stop" | `/privacy/request/#withdraw`, `WithdrawForm.astro`, `/privacy/#withdraw` | Act the same day; delete within 7 days (`docs/DATA-MAP.md` RT-ENQ) |
| Rights: access, correction, erasure, nomination, grievance (ss.11-14) | Request form with all six types; free; timelines stated; no ID needed | `/privacy/request/`, `DataRequestForm.astro`, section 2.3 | Answer within `business.grievance.resolveWithinDays` days (table in 2.3) |
| Purpose limitation, minimisation | Only the brief's fields; no tracking; phone and email not both required | Section 2.1 | None |
| Prohibited data (brief, SPDI sensitive data) | Server-side scan and refusal; hint text on the forms; FAQ and Grievance say we never need IDs | `containsSensitiveNumber`, `copy/en/common.ts` | Never ask for IDs on WhatsApp or email |
| Retention and erasure (s.8(7)) | Notice states 12 months after last message for non-clients; erasure request type | `formNotice`, `/privacy/#retention`, `/privacy/request/` | Monthly purge of old Netlify submissions (`docs/DATA-MAP.md` PJ-01) until Studio automates it |
| Grievance Officer (SPDI r.5(9); DPDP s.8(10), r.14(3)) | Named officer, email, phone, hours; acknowledge in 2 days, resolve in 30; online form | `/grievance/`, `/privacy/request/?type=grievance`, `business.grievance` | Keep the inbox monitored |
| Escalation to the Board | Explained; link to follow once the Board accepts complaints | `/grievance/#escalation` | Add the link when published (TODO) |
| Children (s.9) | Services not aimed at children; 18+ declaration in the consent label; help text for under-18s | `EnquiryForm.astro`, `/privacy/#children` | Delete a minor's enquiry on discovery and reply to the parent or guardian if appropriate |
| Processor role for client sites (s.8(1), (2)) | Terms and FAQ say A&A is the client's Data Processor and the client is the Data Fiduciary | `/terms/#data-processing`, `/faq/#customers-data` | Sign a DPA per client (Studio template, other workstream) |
| Cross-border (s.16) | Notice says Netlify stores data outside India | `formNotice`, `/privacy/#where` | None today (no country restricted) |
| Reasonable security safeguards (s.8(5), r.6; IT Act s.43A) | HTTPS + HSTS, strict CSP, no third-party scripts, input validation, no personal data in logs, same-site check, rate limit | `netlify.toml`, `netlify/lib/enquiry.ts` | Use MFA on Netlify, GitHub and Gmail |
| Breach intimation (s.8(6), r.7; CERT-In 6 hours) | Not a site feature; `/security/` and `security.txt` let outsiders report problems | `docs/INCIDENT-RESPONSE.md` | Follow the incident runbook |
| Cookies | None set; storage table published | `/cookies/` | Update the policy before adding anything non-essential |
| Published stories and quotes | Case studies need `permission: true` and testimonials `consentOnFile: true` in their front matter, or the build fails; nothing renders while the collections are empty | `src/content.config.ts`, `apps/site/README.md` | Keep the client's written permission (email or WhatsApp) before publishing |

## 7. ISO/IEC 27001:2022 Annex A: technical alignment of the site

**Alignment, not certification.** A&A Creations is not ISO/IEC 27001 certified, and the site must
never say it is "ISO certified" or "ISO compliant" (the e2e tests check). This table only records
which site-level technical measures support which Annex A controls, so the business-wide Statement
of Applicability (`docs/security/STATEMENT-OF-APPLICABILITY.md`) can point here. Gaps are listed
honestly.

| Annex A control | What the public site does | Where | Gap or owner task |
|---|---|---|---|
| 5.14 Information transfer | All traffic over HTTPS (HSTS, `upgrade-insecure-requests`); the function forwards to Netlify Forms over HTTPS only | `netlify.toml`, `netlify/lib/enquiry.ts` | Form notifications by Gmail are outside this control |
| 5.23 Information security for use of cloud services | One provider (Netlify) for hosting, function and form storage; region recorded as US; no other cloud services called | Section 5 | MFA and least privilege on the Netlify account (owner) |
| 5.24 Information security incident management planning and preparation | Public reporting route (`/security/`, `security.txt`) feeds the incident plan | `docs/INCIDENT-RESPONSE.md` | None at site level |
| 5.31 Legal, statutory, regulatory and contractual requirements | DPDP and SPDI requirements mapped to site features | Sections 1, 6 | Legal review (section 9) |
| 5.33 Protection of records | Each consent and each rights request is recorded with notice version and timestamp in Netlify Forms | Section 2.1 | Regular CSV export into Studio (owner) |
| 5.34 Privacy and protection of PII | Minimal fields, prohibited-data refusal, no analytics or cookies, rights-request flow, one-step withdrawal | Sections 2, 4 | Retention purge is manual until Studio automates it |
| 6.8 Information security event reporting | `/security/` responsible-disclosure page and `/.well-known/security.txt` | `src/pages/security.astro`, `src/pages/.well-known/security.txt.ts` | Rebuild yearly so `Expires` stays valid |
| 8.8 Management of technical vulnerabilities | Dependabot on the repo; small dependency surface (no client-side frameworks, no third-party scripts) | `.github/dependabot.yml` | Review alerts monthly |
| 8.9 Configuration management | Headers, redirects, CSP and build settings are code in git, reviewed with every change | `netlify.toml`, `apps/site/astro.config.mjs` | Avoid changing headers in the Netlify UI |
| 8.10 Information deletion | Erasure request type; retention period published | `/privacy/request/`, `/privacy/#retention` | Delete in Netlify, Gmail and Studio (section 2.3) |
| 8.11 Data masking | Client IPs are hashed with a salt for rate limiting and never stored | `netlify/lib/enquiry.ts` | The DATA-MAP `subject_hash` is not computed by the site (section 8) |
| 8.12 Data leakage prevention | Prohibited-data refusal; internal pricing stripped from browser bundles; no personal data in logs; CORP and COOP headers; no third-party requests | `netlify/lib/enquiry.ts`, `astro.config.mjs`, `netlify.toml` | None at site level |
| 8.15 Logging | One allow-listed JSON line per function call, no personal data | Section 2.6 | Netlify keeps function logs for a short time only; no long-term log store |
| 8.16 Monitoring activities | Not a site feature | | Watch Netlify deploy and form notifications; a free uptime check is a possible later step |
| 8.20 Networks security / 8.21 Security of network services | TLS and CDN provided by Netlify; strict security headers on every response | `netlify.toml` | Provider-managed |
| 8.24 Use of cryptography | TLS (provider), HSTS; SHA-256 for the rate-limit IP hash | `netlify.toml`, `netlify/lib/enquiry.ts` | Set `RATE_LIMIT_SALT` in Netlify (README) |
| 8.25 Secure development life cycle | Branches, local build, type checks, unit and e2e tests before deploy; Deploy Preview before production | `apps/site/README.md` | No CI pipeline yet: tests are run locally |
| 8.26 Application security requirements | Method, type, size, origin, rate limit, honeypot, validation and notice-version checks on the only server endpoint | Section 2.4 | Rate limit is best effort |
| 8.27 Secure system architecture and engineering principles | Static pages, one small function, no database, no third-party scripts, strict CSP with no inline code | `docs/ARCHITECTURE.md`, this file | None |
| 8.28 Secure coding | Server-side validation and normalisation, output escaping by Astro, no `eval` or inline handlers, TypeScript strict mode | `netlify/lib/enquiry.ts`, `src/` | None |
| 8.29 Security testing in development and acceptance | Unit tests for every validation and abuse rule; e2e loads every page under the production CSP and checks axe, inline code, banned claims and leaked figures | `apps/site/test/`, `tests/e2e/site.spec.ts` | Deploy Preview checks in 2.7 are manual |
| 8.31 Separation of development, test and production environments | Local preview and Netlify Deploy Previews before production; tests use fake data and mocked endpoints | `tests/e2e/`, section 2.7 | Deploy Previews share the production Forms inbox: label test submissions |
| 8.32 Change management | Every change goes through git and a Deploy Preview | `apps/site/README.md` | None |

## 8. Deviations from docs/DATA-MAP.md (for the DATA-MAP owner)

- DATA-MAP proposes consent records and rate-limit counters in Netlify Blobs (`N4`). The launch build
  uses no external packages, so the consent record lives in the Netlify Forms submission (`N3`) and the
  rate limit is in memory (best effort). `N4` is not used.
- DATA-MAP mentions an HMAC `subject_hash` in the consent record. It is not computed at launch; Studio
  can derive it when importing the CSV. (The Statement of Applicability, 8.11, says consent records
  store hashed identifiers: true only once Studio does this.)
- Data-rights requests share the "enquiry" Netlify form (column `form=data-request`, consent columns
  `n/a`) instead of a separate store.

## 9. Needs legal review

1. Whether the 12-month retention for non-client enquiries (and the other DATA-MAP periods) is right,
   and whether any record must be kept longer from 13 May 2027 (one-year log floor).
2. Whether the 18+ declaration folded into the consent label is enough, and how to handle a minor's
   enquiry that arrives anyway.
3. The Terms: deposit and refund clauses (14-day refund timeline, 30-day pause rule), limitation of
   liability, governing law and jurisdiction (Mumbai), the Data Processor clause, and the GST wording
   while A&A is not GST-registered.
4. Whether a static site handed over to a client's own Netlify account makes A&A a processor at all
   (`docs/DATA-MAP.md` §1).
5. Transfers to Netlify, Akismet and Google (US) under DPDP s.16, and whether a consumer Gmail account
   is acceptable for form notifications.
6. Whether consent by a plain checkbox plus the stored notice version is an adequate consent record.
7. The Privacy Notice, data-rights page and Grievance wording, including the Board escalation text
   before 13 May 2027, and whether confirming identity by replying to the contact details already
   held is enough before acting on an erasure or access request.
8. The `/security/` promise not to take legal action against good-faith research.
