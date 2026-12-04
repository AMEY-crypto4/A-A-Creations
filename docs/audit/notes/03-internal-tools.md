# 03 - Internal tools and server functions (legacy site-v1)

Audit date: 2026-11-22. Scope: the 9 internal tool pages, `assets/admin-shell.js`, `assets/logo-gen-engine.js`,
and every file in `legacy/site-v1/netlify/functions/` (including `lib/` and `package.json`). I also read
`netlify.toml` and `robots.txt` because they hold the only other "protection" for these tools.

Method: I read every listed file in full. I ran nothing. There are no tests in the legacy code. Every
"works / broken" call below comes from reading the code, not from running it. All paths are relative to
`legacy/site-v1/` unless they start with `docs/`.

## Read this first

1. **SECRET FOUND. A shared passcode is hard-coded in plain text in all 9 tool pages**, value starting
   `aacr...` (redacted). It is committed to this repo's git history (commit `c215dae`, "Import legacy static
   site"). The repo has no remote configured today, so it has not been pushed from here. Anyone who opens
   the page source of the live site can read it. Treat it as public. If the owner uses it anywhere else,
   change it there.
2. **None of the 8 server functions checks who is calling.** If this version is deployed, anyone on the
   internet can read, change and delete all stored leads, invoices, projects, logos and templates. They can
   also spend the owner's Google Places quota. The passcode only hides the page UI. I did not check whether
   the live site at https://aacreations.netlify.app runs these functions. The owner should check.
3. **No Google Places API key or other API key is hard-coded.** The key is read from an environment
   variable on the server.
4. **Probable blocker (unverified):** every Blobs-backed function uses the Lambda-style handler but never
   calls `connectLambda(event)`. The `@netlify/blobs` README says Lambda-compatibility functions must call
   it before `getStore()`. If that applies, every save and load fails in production. See note B in
   section 1.

---

## 1. Tool inventory

| Tool | What it does | UI file | Function(s) it calls | Where data is stored | External APIs / hosts | Status (code reading, not run) |
|---|---|---|---|---|---|---|
| Dashboard | Shows 5 counts and links to the other tools | `internal-dashboard.html` | GET `leads-store`, `projects`, `invoices`, `logo-library` (`internal-dashboard.html:122-127`) | Nothing of its own | Google Fonts | Partly works. The counts show "-" if the functions fail (note B). |
| Lead Finder | Searches Google Places by category and location, scores each business's website 0-100, flags "no website", suggests listing platforms, stores leads, sets status, bulk status and delete, CSV export, hands a lead to Site Builder | `leads-tool.html` | GET `find-leads` (`leads-tool.html:236`); GET/POST/DELETE `leads-store` (`:317`, `:453`, `:467`, `:485`, `:505`) | Netlify Blobs store `aa-leads`, key `all-leads` (`netlify/functions/find-leads.js:8-9`). sessionStorage `aa_handoff_lead` for the handoff (`leads-tool.html:478`). CSV goes to the user's device. | Google Places Text Search and Place Details (legacy endpoints, `find-leads.js:56`, `:67`). An HTTP fetch of every listed website (`lib/website-analyzer.js:36`). | Partly works. Search and scoring should work if the key is set and the legacy Places API is enabled. Saving probably fails silently, yet the UI still says "Saved to your database" (`find-leads.js:120-126`, `leads-tool.html:259-260`). Large searches can hit the function time limit (note C). |
| Site Builder | Form -> site spec -> generated static site (1, 3 or 4 pages) as a zip. Live preview in an iframe. Can prefill from a stored lead. | `site-builder.html` | POST `generate-site` and `generate-site?preview=true` (`site-builder.html:380`, `:424`); GET `leads-store` for the picker (`:294`) | Nothing on the server. The spec lives only in the form. | Generated pages load Google Fonts and GSAP from cdnjs (`lib/components.js:248-249`, `:286-287`) | Works for generating (no Blobs). The lead picker depends on `leads-store` (note B). Generated sites have an "invisible sections" bug if GSAP fails to load (section 4, #17). |
| Invoicing | Quotes and invoices with line items, quick-add from package/add-on prices, discount %, one tax %, 50% deposit/final types, status, print to PDF | `invoices.html` | GET `invoices?pricing=true` (`invoices.html:224`); GET/POST/DELETE `invoices` (`:345`, `:366`, `:387`, `:429`, `:440`); GET `leads-store` (`:233`) | Blobs store `aa-invoices`, keys `all-invoices` and `invoice-counter` (`netlify/functions/invoices.js:9-11`) | None | Probably broken (note B). The price quick-add works because it returns before any Blobs call (`invoices.js:55-57`). |
| Projects | Client pipeline (9 stages), price, notes, per-type onboarding checklists, pipeline value stats | `projects.html` | GET/POST/DELETE `projects` (`projects.html:149`, `:188`, `:301`, `:313`) | Blobs store `aa-projects`, key `all-projects` (`netlify/functions/projects.js:8-9`) | None | Probably broken (note B). |
| QR Generator | Builds QR codes for WhatsApp chat, Google review link, UPI payment, URL, vCard, free text. PNG download. | `qr-tool.html` | None | Nothing (in-page only) | qrcodejs 1.0.0 from cdnjs (`qr-tool.html:10`), Google Fonts | Works. Small bug: after a reload with the gate flag set, the form is empty until a tab is clicked (`qr-tool.html:89-92`; only `checkPasscode` calls `switchType`, `:86`). |
| Logo Generator | 6 SVG logo styles from business name and 2 colours. SVG/PNG download. Save to a library. | `logo-generator.html` + `assets/logo-gen-engine.js` | GET/POST/DELETE `logo-library` (`logo-generator.html:218`, `:245`, `:268`) | Blobs store `aa-logos`, key `all-logos` (`netlify/functions/logo-library.js:8-9`) | Google Fonts (for the page only) | Generating works (pure client-side). Save and library are probably broken (note B). Pressing Enter on the passcode box calls `generateLogos()`, not `checkPasscode()` (`logo-generator.html:111`). |
| Competitor Snapshot | Scores one URL with the same analyzer as the Lead Finder and prints a verdict and signals | `competitor-snapshot.html` | GET `competitor-snapshot?url=` (`competitor-snapshot.html:109`) | Nothing | Fetches any URL the caller gives (`netlify/functions/competitor-snapshot.js:12-22`) | Works (no Blobs). Has an SSRF problem (section 4, #4). |
| Review Templates | 6 built-in review **response** templates plus custom ones, filter by platform and scenario, copy | `review-templates.html` | GET/POST/DELETE `review-templates` (`review-templates.html:120`, `:173`, `:193`) | Blobs store `aa-review-templates`, key `custom-templates` (`netlify/functions/review-templates.js:7-8`) | None | Partly works. Built-in templates display. **The Copy button is broken for every template**: `onclick="copyTemplate(this, ${JSON.stringify(t.text)})"` puts a double-quoted string inside a double-quoted attribute, so the attribute ends early (`review-templates.html:146`). I worked this out from HTML parsing rules; I did not click it. Custom saves are probably broken (note B). |
| Admin shell | Injects a left sidebar once `#toolScreen` is visible | `assets/admin-shell.js` | None | localStorage `aa_sidebar_collapsed` (UI setting only, `admin-shell.js:26`, `:87`, `:93`) | None | Works. The comment says "five pages" (`:5`) but the menu lists 9 (`:8-18`). |

### Server functions

| Function | Methods | What it does | Storage | Method check | Auth check |
|---|---|---|---|---|---|
| `find-leads.js` | any (no check) | Places Text Search -> Place Details per result -> website analysis -> merge into store | `aa-leads/all-leads` | None | None |
| `leads-store.js` | GET, POST, DELETE | List and filter leads with stats; set status; delete by id | `aa-leads/all-leads` | Yes (`:29`, `:66`, `:89`, 405 at `:101`) | None |
| `generate-site.js` | GET, POST | GET lists categories; POST builds the site (zip, or JSON in preview mode) | None | Yes (`:13`, `:19`) | None |
| `invoices.js` | GET, POST, DELETE | Pricing list; list/filter invoices with stats; create; update status/amountPaid; delete | `aa-invoices/all-invoices`, `aa-invoices/invoice-counter` | Yes | None |
| `projects.js` | GET, POST, DELETE | List with stats; create; update (merges the whole body); delete | `aa-projects/all-projects` | Yes | None |
| `logo-library.js` | GET, POST, DELETE | List, save, delete logos (raw SVG) | `aa-logos/all-logos` | Yes | None |
| `review-templates.js` | GET, POST, DELETE | List, save, delete custom templates | `aa-review-templates/custom-templates` | Yes | None |
| `competitor-snapshot.js` | any (no check) | Score one URL | None | None | None |

Support libraries: `lib/website-analyzer.js` (scoring), `lib/build-engine.js`, `lib/components.js`,
`lib/site-templates.js`, `lib/theme.js` (site generator), `lib/pricing-data.js` (invoice price list).

**Note A - storage pattern.** Every store keeps the whole dataset as one JSON array under one key. Each write
reads the full array, changes it and writes it all back (for example `leads-store.js:77-84`). Two writes at
the same time lose one of them. The array grows without limit, and every GET returns all of it.

**Note B - probable Blobs blocker (unverified).** All functions use `exports.handler = async (event)`
(Lambda-compatibility mode). None calls `connectLambda(event)`; a search of `netlify/` finds no such
call. The `@netlify/blobs` README says functions in this mode must call `connectLambda(event)` before
`getStore()`, or `getStore()` throws. If that is true for the deployed version, then `leads-store`,
`invoices` (except `?pricing=true`), `projects`, `logo-library` and `review-templates` return HTTP 500.
`find-leads` catches the error, logs it and still answers (`find-leads.js:121-126`). To confirm, run one of
these functions on a Netlify deploy preview and call it.

**Note C - time limits.** `find-leads` runs Text Search (5 s timeout, `find-leads.js:57`), then up to 20
Place Details calls in parallel (4 s, `:68`), then up to 20 website fetches in parallel (4 s each, plus an
unlimited body read; see section 4, #9). The worst case is well over 10 seconds. I believe Netlify's
default limit for synchronous functions is 10 seconds (unverified for this site's plan). The UI itself
warns "10-15 seconds per category" (`leads-tool.html:226`).

---

## 2. Access control

### The mechanism

Every tool page has the same client-side gate. Example from `leads-tool.html:165-183`:

```js
// Not real security — this only stops casual/accidental visits and search engines
// (robots.txt + noindex tag handle the search engine part). Anyone determined
// can view-source and see this. Change this to whatever you like.
const PASSCODE = "aacr…";            // value redacted in this report

function checkPasscode() {
  const input = document.getElementById('passcodeInput').value;
  if (input === PASSCODE) {
    document.getElementById('gateScreen').style.display = 'none';
    document.getElementById('toolScreen').style.display = 'block';
    sessionStorage.setItem('aa_gate_passed', '1');
  } ...
}
if (sessionStorage.getItem('aa_gate_passed') === '1') { /* show the tool */ }
```

The code comment admits it is not security.

### Per tool

| Tool page | Page gate (file:line of `PASSCODE`) | Server-side check | `noindex` meta | `X-Robots-Tag` header | `robots.txt` Disallow |
|---|---|---|---|---|---|
| `internal-dashboard.html` | Shared passcode, `:101` | None (calls 4 open functions) | `:6` | `netlify.toml:25-28` | `robots.txt:7` |
| `leads-tool.html` | Shared passcode, `:168` | None (`find-leads`, `leads-store`) | `:6` | `netlify.toml:5-8` | `robots.txt:3` |
| `site-builder.html` | Shared passcode, `:183` | None (`generate-site`, `leads-store`) | `:6` | `netlify.toml:10-13` | `robots.txt:4` |
| `invoices.html` | Shared passcode, `:183` | None (`invoices`, `leads-store`) | `:6` | `netlify.toml:15-18` | `robots.txt:5` |
| `projects.html` | Shared passcode, `:124` | None (`projects`) | `:6` | `netlify.toml:20-23` | `robots.txt:6` |
| `qr-tool.html` | Shared passcode, `:80` | No server calls | `:6` | `netlify.toml:30-33` | `robots.txt:8` |
| `logo-generator.html` | Shared passcode, `:99` | None (`logo-library`) | `:6` | `netlify.toml:35-38` | `robots.txt:9` |
| `competitor-snapshot.html` | Shared passcode, `:72` | None (`competitor-snapshot`) | `:6` | `netlify.toml:40-43` | `robots.txt:10` |
| `review-templates.html` | Shared passcode, `:90` | None (`review-templates`) | `:6` | `netlify.toml:45-48` | `robots.txt:11` |

### Ways around the gate (each one is enough)

1. View the page source. The passcode is a string literal (lines above).
2. Run `sessionStorage.setItem('aa_gate_passed','1')` in the console and reload. The flag is a fixed value
   that has nothing to do with the passcode, and all 9 pages accept it.
3. Skip the pages. Call `/.netlify/functions/<name>` directly with curl. No function looks at headers,
   cookies or tokens. All handlers are listed in the server functions table above.
4. One passcode for all 9 tools. There is no lockout and no per-user identity.

`robots.txt:3-11` lists every internal page by name, so it tells anyone where the tools are. `noindex`
only keeps them out of search results.

### Against the brief

The brief (section 3, "Auth for Studio") forbids shared passcodes and client-side-only gating, and requires
a server-side auth check on every Studio API route. The legacy tools fail all three. They have a shared
passcode, they gate only on the client, and they have no server-side auth at all.

Interim options: Netlify site password protection or Basic-Auth headers is **PAID - needs owner approval**
(Pro plan). The free alternative is the brief's own plan: build Studio locally first, deploy only the
public site, and when Studio is deployed, use Supabase Auth (free tier) with a JWT check in every function.
Until then, the legacy tool pages and functions should not be deployed.

---

## 3. Secrets and keys

### FOUND: hard-coded shared passcode (prominent)

| What | Where | Value shown | In git? |
|---|---|---|---|
| Shared tool passcode, plain text, same value in all 9 files | `competitor-snapshot.html:72`, `internal-dashboard.html:101`, `invoices.html:183`, `leads-tool.html:168`, `logo-generator.html:99`, `projects.html:124`, `qr-tool.html:80`, `review-templates.html:90`, `site-builder.html:183` | `aacr…` (first 4 chars only) | Yes, commit `c215dae` in this repo. No git remote is configured, so it has not been pushed from this repo. Older copies on disk and any live deploy also expose it. |

What to do: never reuse this value. Do not carry it into Studio. When legacy pages are removed from git
later, remember the value stays in history. That is acceptable only because the value is already public
in the live page source, if that version is live.

### Google Places API key

- Read from the environment variable `GOOGLE_PLACES_API_KEY` (`netlify/functions/find-leads.js:3`, `:76`).
- Used only on the server, in the request URL to Google (`find-leads.js:56`, `:67`). The legacy Places
  endpoints put the key in the query string. The newer Places API takes it in an `X-Goog-Api-Key` header,
  which keeps it out of URL logs.
- I found no path that sends the key to the browser. The function returns `err.message` and Google's
  `error_message` to the caller (`find-leads.js:60`, `:130`). Those normally do not contain the key, but
  returning raw error text is still a risk (section 4, #14).
- If the key is missing, the function returns the env var name and setup steps to any caller
  (`find-leads.js:77-79`). This is low risk, but it is information about internals.
- Because `find-leads` has no auth, **anyone can make the owner's key pay for searches** (section 4, #3).
  The key itself does not leak.

### Other checks

- I searched all of `legacy/site-v1/` for common key formats (Google `AIza...`, Stripe/Razorpay `sk_`/`rzp_`,
  GitHub `ghp_`, Slack `xox`, PEM blocks, and `apiKey`/`secret`/`token`/`password` assignments). I found
  none.
- `process.env` is used in exactly one place (`find-leads.js:76`).
- No `.env` file, lockfile or `node_modules` exists in `legacy/site-v1/`.
- `lib/website-analyzer.js:8` sends the owner's real email in the User-Agent of every website fetch. That is
  not a secret. It is a deliberate contact line, but every scanned site will see it.

---

## 4. Security issues

Severity uses this scale. Critical: anyone can take or destroy data or cost money now. High: easy to
exploit with serious effect. Medium: real but limited. Low: hardening.

The XSS ratings are for the legacy setup, where there is no login session to steal. The same patterns
would be High in Studio once real sessions exist.

| # | Issue | Where | Severity |
|---|---|---|---|
| 1 | **No authentication on any function.** Anyone can GET all leads (names, phones, addresses), all invoices (client names, phones, emails, amounts) and all projects (client contacts, notes, prices). Anyone can POST changes and DELETE any record by id. | `find-leads.js:73`, `leads-store.js:25`, `invoices.js:48`, `projects.js:22`, `logo-library.js:21`, `review-templates.js:20`, `competitor-snapshot.js:8`, `generate-site.js:10` | Critical |
| 2 | **Client-side shared passcode is the only gate**, hard-coded in 9 files and committed to git (section 2, section 3) | e.g. `leads-tool.html:168`, `:180-183` | Critical (design), passcode exposure High |
| 3 | **Cost abuse of Google Places.** Each `find-leads` call makes 1 Text Search and up to 20 Place Details calls (`find-leads.js:84`, `:94`). There is no auth, no rate limit and no daily cap in the code. The Details fields (`formatted_phone_number`, `website`, `rating`, `user_ratings_total`, `:66`) are, I believe, in the higher-priced data tiers (unverified; check current Google pricing). It also triggers up to 20 outbound website fetches per call. | `find-leads.js:55-71`, `:84-116` | High |
| 4 | **SSRF.** `competitor-snapshot` fetches any `http(s)` URL the caller gives. It has no host or IP allow-list, no block on `localhost`, `127.0.0.1`, `10.x`, `169.254.x` or other internal addresses, no port limit, and it follows redirects (default `fetch`). The body is not returned, but the signals leak facts about it: whether it loaded, word count, `<table>` count, copyright year, viewport and favicon presence. No auth, so anyone can use it as a scanning proxy that carries the owner's email in its User-Agent. `find-leads` fetches whatever website a Google listing names, which is the same primitive with less attacker control. | `competitor-snapshot.js:12-22`; `lib/website-analyzer.js:25-37` | High |
| 5 | **Stored XSS through the logo library.** POST stores any `svg` string (`logo-library.js:33-35`, `:43`). The library view inserts it raw with `innerHTML` (`logo-generator.html:253-255`). `uniquifySvgIds` only renames ids and does not clean anything (`:122-134`). A payload like `<img src=x onerror=...>` runs when the owner opens "Saved Library". | `logo-library.js:43`, `logo-generator.html:255` | High |
| 6 | **Stored XSS through review templates.** Custom `text` is stored as sent (`review-templates.js:39`) and written into an `onclick` attribute through `JSON.stringify` with no HTML escaping (`review-templates.html:146`). Text such as `a onmouseover=alert(1) b` becomes a live attribute. The same line breaks Copy for every template. | `review-templates.html:146` | Medium |
| 7 | **Stored XSS through invoice line items.** The server checks only that `qty` is not `undefined` and stores line items as sent (`invoices.js:113-117`, `:132`). `viewInvoice` prints `${li.qty}` without escaping (`invoices.html:449`). An attacker could also inject fake payment details into an invoice the owner then prints and sends. | `invoices.js:132`, `invoices.html:449` | Medium |
| 8 | **Stored XSS through project checklists.** Checklist `task` values are written into `value="..."` using `escapeHtml` (`projects.html:257`). `escapeHtml` does not escape quotes (#10), so a task containing `"` can add event-handler attributes. Projects are writable without auth. `projects.js:48` also merges the whole request body into the record (mass assignment), so any field can be set or overwritten. | `projects.html:257`, `projects.js:48`, `:66` | Medium |
| 9 | **Unbounded response read in the analyzer.** `fetchWithTimeout` clears its timer as soon as headers arrive (`website-analyzer.js:10-18`). The body is then read with `resp.text()` with no timeout and no size cap (`:37`). A slow or huge response holds the function until the platform kills it, or uses up its memory. HTTP status and content type are also ignored. | `lib/website-analyzer.js:10-18`, `:36-37` | Medium |
| 10 | **`escapeHtml` is unsafe in attributes.** The helper copies text into a DOM node and reads back `innerHTML` (e.g. `leads-tool.html:197-201`). That escapes `& < >` but not `"` or `'`. It is used inside attributes in several places: `leads-tool.html:285`, `:363`, `:394`, `:403`; `projects.html:257`; `site-builder.html:228-229`, `:243-244`, `:255`; `invoices.html:256`. | see list | Medium (pattern) |
| 11 | **Lead names from Google can break out of `onclick`.** `deleteLead('${l.id}', '${escapeHtml(l.name).replace(/'/g, "\\'")}')` (`leads-tool.html:403`). A business name containing `"`, or `\'`, escapes the attribute or the JS string. Business owners control their Google listing names. Lead `website` values go into `href` with no scheme check (`:285`, `:394`). | `leads-tool.html:285`, `:394`, `:403` | Low-Medium |
| 12 | **Script injection in generated sites and the builder preview.** `schemaScript` puts `JSON.stringify(schema)` inside `<script type="application/ld+json">` (`lib/components.js:244`). `JSON.stringify` does not escape `</script>`, so a business name or "about" text containing `</script><script>...` runs as script. The preview iframe uses `srcdoc` with no `sandbox` (`site-builder.html:397`), so that script runs with the tool page's origin. It also ships inside the client's zip. The business name can come from a Google listing through the Lead Finder handoff (`leads-tool.html:478`, `site-builder.html:275`). | `lib/components.js:244`, `site-builder.html:397` | Medium |
| 13 | **Missing input validation and limits on all functions.** No schema validation, no length limits and no type checks. Examples: `query`/`location` of any length (`find-leads.js:82-83`); `max_results` can be `NaN` or negative and is passed to `slice` (`:84`); line-item fields of any type (`invoices.js:113-117`); `price` stored without a cast (`projects.js:62`); `platform`/`scenario` not checked against the allowed list (`review-templates.js:31-39`); no size limit on SVG (`logo-library.js:43`) or site spec (`generate-site.js:25`). Together with note A, one large write can push the GET response past the platform's response size limit (6 MB, I believe; unverified) and break the tool. | listed | Medium |
| 14 | **Error messages leak internals.** Every function returns `err.message` to the caller: `find-leads.js:130`, `leads-store.js:103`, `invoices.js:164`, `projects.js:87`, `logo-library.js:63`, `review-templates.js:58`, `competitor-snapshot.js:31`, `generate-site.js:60`. Google's raw error is passed through at `find-leads.js:60`. | listed | Low |
| 15 | **Race conditions and non-atomic invoice numbers.** The counter is read, incremented and written in separate steps (`invoices.js:26-32`), then the invoice list is saved separately (`:144-146`). Two invoices created at once can get the same number. A failure between the steps leaves a gap. Whole-array rewrites lose concurrent edits (note A). | `invoices.js:26-32`, `:144-146` | Medium (data integrity) |
| 16 | **CORS and CSRF.** No function sets any `Access-Control-*` header, so other websites cannot read the responses in a browser. But every POST handler runs `JSON.parse(event.body)` whatever the `Content-Type` (e.g. `leads-store.js:67`), so another site can send a "simple" `text/plain` POST that is processed. GET endpoints (`find-leads`, `competitor-snapshot`) can be triggered from any page. Without auth this is a minor extra, but Studio must not copy it. | `leads-store.js:67`, `invoices.js:81`, `projects.js:39`, `logo-library.js:32`, `review-templates.js:30` | Low (now) |
| 17 | **Generated sites can hide their own content.** `.reveal` sets `opacity:0` (`lib/components.js:102`). Only GSAP from cdnjs makes those sections visible. Nothing adds `.is-visible` (`:103`), and the script quits if `gsap` is undefined (`:252`). If the CDN is blocked or slow to fail, the Services, Gallery, Testimonials and Contact sections stay invisible (`:150`, `:167`, `:181`, `:194`). | `lib/components.js:102-106`, `:247-273` | Medium (functional) |
| 18 | **Third-party scripts and fonts without SRI.** `qr-tool.html:10` (qrcodejs 1.0.0, cdnjs); Google Fonts on every tool page (e.g. `leads-tool.html:8`); GSAP and Google Fonts in every generated client site (`lib/components.js:248-249`, `:286-287`). The brief requires self-hosting. qrcodejs 1.0.0 is unmaintained, and I believe it throws "code length overflow" on long payloads (unverified). | listed | Low |
| 19 | **CSV formula injection.** Cells are quoted, but values starting with `=`, `+`, `-`, `@` are not neutralised (`leads-tool.html:525-527`). Lead names come from Google. | `leads-tool.html:517-535` | Low |
| 20 | **No security headers on tool pages.** `netlify.toml` sets only `X-Robots-Tag` (`:5-48`). There is no CSP, HSTS, frame-ancestors, etc. | `netlify.toml` | Low |
| 21 | **No robots.txt check before fetching sites.** The analyzer fetches homepages without reading the target's `robots.txt`. The brief requires respecting it. | `lib/website-analyzer.js:36` | Low (compliance) |
| 22 | **No audit trail.** Deletes are hard deletes with no log (`leads-store.js:95-98`, `invoices.js:156-159`, `projects.js:79-82`, `logo-library.js:55-58`, `review-templates.js:50-53`). | listed | Low (now), required by brief |

### Dependencies (`netlify/functions/package.json:4-7`)

| Package | Declared | Risk notes |
|---|---|---|
| `@netlify/blobs` | `^8.0.0` (caret, not pinned) | No lockfile, so the installed version can drift. Probably needs `connectLambda(event)` in Lambda-mode handlers (note B). Newer majors exist, I believe (unverified). |
| `jszip` | `^3.10.1` (caret) | The past advisories I know of (prototype pollution, and path traversal when *loading* zips) were fixed before 3.10.1 and affect reading zips, not generating them. This code only generates zips (`generate-site.js:44-48`). Low risk. Run `npm audit` to confirm (not run). |

The brief requires pinned versions, a clean or documented `npm audit`, and Dependabot or Renovate. None of
these exists here.

---

## 5. Personal data

A sole trader's business mobile number, or a contact person's name and email, is data about an individual.
Treat lead and client contact fields as personal data.

| Tool | Data about individuals | Where it goes | Kept for |
|---|---|---|---|
| Lead Finder | Business name (often a person's name for sole traders), phone, address, rating, website, all from Google Places (`find-leads.js:103-114`) | Netlify Blobs `aa-leads` (region unknown, so cross-border status is unknown). **Readable by anyone through `GET leads-store`** (section 4, #1). CSV export with name, address and phone goes to the user's device (`leads-tool.html:519-524`). sessionStorage handoff to Site Builder (`:478`). Prefills invoices (`invoices.html:243-244`). | Forever. No retention or purge. Deleted only by hand. |
| Invoicing | Client name, phone, email, amounts, free-text notes (`invoices.js:124-142`) | Blobs `aa-invoices`, publicly readable through `GET invoices`. Printed or saved as PDF by the owner. | Forever |
| Projects | Client name, contact (phone or email, free text), notes (free text, can hold anything), price (`projects.js:56-70`) | Blobs `aa-projects`, publicly readable | Forever |
| Projects - onboarding checklist | **The "Platform Onboarding" template has a step "Collect KYC documents (FSSAI, PAN, GST, bank details, Aadhaar)"** (`projects.html:194`). The tool does not store the documents. But the process it describes collects Aadhaar, PAN and bank details, which the brief says must not be collected anywhere without asking the owner first. | Checklist text only, in Blobs | n/a |
| Site Builder | Client business phone, WhatsApp, email, address; testimonial author names (the client's customers) (`site-builder.html:330-358`) | Sent to `generate-site`. Not stored on the server. Published in the client's generated site and JSON-LD (`lib/components.js:230-245`). Generated sites include a Netlify Forms contact form collecting name, phone and message from the client's visitors, with no notice or consent checkbox (`lib/components.js:199-206`). | In the zip and the client's live site |
| Logo Generator | Business name only | Blobs `aa-logos`, publicly readable | Forever |
| QR Generator | vCard name, phone and email, typed by the user (placeholder is the owner's own name and contact, `qr-tool.html:116-119`) | In the page only. Nothing is sent to A&A servers. The page does load a third-party script (`:10`). | Not stored |
| Competitor Snapshot | A URL only | Not stored | n/a |
| Review Templates | None (placeholders like `[Name]`) | Blobs, publicly readable | Forever |

Other points:

- **Google Maps Platform terms (unverified detail, check the current Service Specific Terms).** As I
  understand them, Places content other than the `place_id` may not be stored long term, and Places data
  shown without a Google map needs Google attribution. The Lead Finder stores name, phone, address and
  rating indefinitely and shows no attribution. Studio should store the `place_id` plus what the owner
  adds or confirms, and refresh the rest when needed.
- Logging: only `find-leads.js:125` logs, and it logs an error message without personal data.
- No consent records, no notices, no data-subject request handling, no retention jobs in any tool.

---

## 6. Reusable logic worth porting to Studio

### 6.1 "Outdated website" score (`lib/website-analyzer.js:20-62`)

A 0-100 score, capped at 100 (`:61`). It is additive. One homepage GET with a 4 s timeout (`:36`).

| Signal | Points | Line |
|---|---|---|
| No website listed | Score set to **0**, signal "no website listed - hot lead" (return early) | `:23` |
| URL cannot be parsed | Score set to 20 (return early) | `:26` |
| Hosted on a free builder (14 domains: wixsite.com, weebly.com, business.site, sites.google.com, godaddysites.com, square.site, webs.com, yolasite.com, jimdofree.com, webnode.com, strikingly.com, carrd.co, blogspot.com, wordpress.com) | +25 | `:7`, `:29-31` |
| `http:` not `https:` | +15 | `:32` |
| Fetch failed or timed out | +20 (return early) | `:38-42` |
| No `name="viewport"` / `name='viewport'` | +20 | `:45` |
| 3 or more `<table` tags | +15 | `:46-47` |
| 3 or fewer internal links (`href` starting `./`, `/` or `#`) | +15 | `:48-49` |
| Under 150 words after stripping tags | +10 | `:50-52` |
| Oldest copyright year found is 2019 or earlier | +10 | `:53-57` |
| No `rel="icon"` / `rel="shortcut icon"` | +5 | `:58` |
| `<frameset` or `.swf` | +20 | `:59` |

The maximum raw total is 135. Weaknesses to fix when porting:

- A no-website lead scores 0, so it sorts *below* good sites even though it is the hottest lead. The
  separate "no website" flag carries that meaning instead.
- Absolute same-site links do not count as internal. Many WordPress sites use absolute links and will get
  a false +15.
- Script and style text counts as words.
- "Oldest year" means "(c) 2015-2025" scores as 2015.
- Unquoted `name=viewport` and `rel=icon` are missed.
- The HTTP status is ignored (a 404 page is scored like a real site).
- The `http:` check uses the listed URL, not the final URL after redirects.
- Score bands differ between pages: Lead Finder uses 40/20 (`leads-tool.html:191-195`), the Snapshot badge
  uses 35/15 (`competitor-snapshot.html:86-90`), and the Snapshot verdict uses 60/35/15
  (`competitor-snapshot.js:24-27`). Pick one set.

### 6.2 No-website detection and lead merge

- No website = Place Details returns no `website` field (`find-leads.js:100`, filter at `leads-store.js:42-44`).
- Merge by Google `place_id`. Re-found leads keep their status and get `lastSeenAt`. New leads get
  `status: "New"` and `foundAt` (`find-leads.js:20-35`). Port this as an upsert on a unique `place_id`.

### 6.3 Suggested platforms per category (`find-leads.js:37-53`)

The category is matched by keyword substring against the **search text**; the first match wins. Suggestions
are attached only when the lead has no website (`:113`).

| Keywords | Suggested platforms |
|---|---|
| restaurant, cafe, coffee, bakery, food, dining, dhaba, bar | Zomato, Swiggy, Google Business |
| hotel, lodge, resort, guest house, homestay, hostel | MakeMyTrip, Goibibo, Booking.com, Google Business |
| salon, spa, beauty, parlour, parlor | Urban Company, Justdial, Google Business |
| plumber, electrician, carpenter, repair, home service, handyman, ac service, pest control | Urban Company, Justdial, Sulekha |
| doctor, clinic, dentist, physio, hospital, diagnostic | Practo, Justdial, Google Business |
| gym, fitness, yoga, trainer | Justdial, Google Business, Instagram |
| retail, boutique, shop, store, clothing, jewellery, jewelry | Instagram Shop, WhatsApp Catalog, Google Business |
| school, tutor, coaching, institute, academy | Justdial, Google Business, UrbanPro |
| (no match) | Justdial, IndiaMART, Google Business |

Bug to fix: substring matching means "barber" matches "bar" and gets Zomato/Swiggy, and "space" matches
"spa". Match whole words, or use Google's place `types`.

### 6.4 Lead categories and statuses

- Categories are free text. The search box accepts a comma-separated list, defaulting to "plumbers"
  (`leads-tool.html:94`). There is no fixed list. The keyword groups in 6.3 are the only implicit
  taxonomy (8 groups).
- Lead statuses: New, Contacted, Interested, Converted, Not Interested (`leads-store.js:23`). These differ
  from the project pipeline in 6.6. Studio should use one pipeline.
- Site Builder maps a lead to a template by keyword: restaurant/cafe/food -> restaurant, salon/spa ->
  salon, else home-services (`site-builder.html:279-287`, duplicated at `:310-319`).

### 6.5 Invoices and quotes

- Numbering: one counter for every document type, format `AA-INV-0001` (zero-padded to 4,
  `invoices.js:26-32`). Quotes also get `AA-INV-` numbers. The brief wants a separate `AA-Q-0001` series. In
  Postgres use one sequence per series, inside a transaction.
- Types: Quote, Deposit Invoice, Final Invoice, Full Payment Invoice, Custom (`invoices.js:123`).
- Statuses: Draft, Sent, Paid, Overdue, Cancelled (`invoices.js:13`).
- Totals: subtotal = sum of qty x unitPrice. Discount % applies first, then tax % on the discounted amount.
  Each figure is rounded to 2 decimals (`invoices.js:34-46`). The client side repeats the same maths
  (`invoices.html:280-304`).
- 50/50 deposit: Deposit and Final types multiply each unit price by 0.5 **in the browser before saving**
  (`invoices.html:275-278`, `:311-316`). The stored invoice loses the full price, and Final is not linked
  to its Deposit. Studio should store the full quote and derive the deposit and balance from it.
- GST: only one "Tax % (GST if applicable)" field (`invoices.html:139`). There is no GSTIN, HSN/SAC, place
  of supply or CGST/SGST/IGST split.
- `amountPaid` exists in the API (`invoices.js:96-98`) but no UI sets it. "Outstanding" is the sum of the
  totals of Sent and Overdue invoices, ignoring part payments (`invoices.js:70`).
- Print to PDF uses `window.print()` with print-only CSS (`invoices.html:76`, `:178`). The header uses the
  real contact details (`invoices.html:454`).
- Formatting INR: `toLocaleString('en-IN')` (`invoices.html:206-208`). Worth keeping.
- Price list for quick-add: `lib/pricing-data.js:6-30` (3 packages, 17 add-ons). It matches the prices in
  `pricing.html`, but `pricing.html` has items this list lacks: Social Media Activation Rs 2,000
  (`pricing.html:215`), Zomato + Swiggy Onboarding from Rs 12,999 (`:216`), Local Directory Listings
  Rs 1,999 (`:217`). I did not find "Extra Revision Round" (Rs 1,499 in `pricing-data.js:17`) on
  `pricing.html`. Studio should read one shared business-data file.

### 6.6 Project pipeline and checklists

- Stages: Lead -> Audit Sent -> Quoted -> Deposit Paid -> In Progress -> Review -> Delivered -> Fully Paid /
  Lost (`projects.js:10`). This is the same pipeline the brief asks for.
- Stats: active = not Fully Paid and not Lost. Pipeline value = sum of active prices. Paid = sum of Fully Paid
  prices (`projects.js:28-34`).
- Project types: Website, Platform Onboarding, Ads Setup, Growth Retainer, Other (`projects.html:89-95`).
- Checklist templates (`projects.html:192-232`): Platform Onboarding (12 steps: compliance, KYC, menu and
  pricing, Zomato and Swiggy submit/live, socials, Google Business Profile, launch config, test orders),
  Ads Setup (9 steps, ending in the client controlling their own budget), Growth Retainer (6 steps). Website
  has no template. Port these as editable templates, but rewrite the KYC step so A&A does not collect or
  store Aadhaar, PAN or bank details (section 5).

### 6.7 Site generator (`netlify/functions/lib/`)

- Flow: spec JSON -> `validateSpec` (required `businessName`, `category`, `package`; package in
  starter/growth/custom; `build-engine.js:11-22`) -> `normalizeSpec` defaults (`:24-36`) -> theme -> pages
  -> `{ filename: content }` -> zip with JSZip (`generate-site.js:43-58`) or JSON for preview (`:38-41`).
  The engine has no Netlify-specific code, so it can be tested in isolation.
- Tiers: starter = `index.html` only, with anchor nav; growth = index + services + contact; custom = growth +
  gallery (`build-engine.js:117-144`). Also writes `sitemap.xml` (placeholder domain if blank, `:146-151`)
  and `robots.txt` (`:153`; its `Sitemap:` line is relative, which is wrong, since it should be an
  absolute URL).
- Verticals: only 3, `home-services`, `restaurant`, `salon` (`site-templates.js:7-64`). Unknown keys fall back
  to home-services (`:66-68`). Each vertical defines a label, CTA texts, section labels and intros, contact
  heading, form placeholders, 3 default services and 3 trust points. The brief wants 6 verticals. Some
  default trust points are factual claims about the client that nobody has checked ("Licensed &
  experienced", `site-templates.js:24`; "Trained, experienced staff", `:62`). Under the "never invent facts"
  rule these must become owner-confirmed fields.
- Components (`components.js`): nav, hero, trust strip, services, gallery, testimonials, contact (Netlify
  Forms + honeypot), WhatsApp button (`wa.me/<digits>?text=`), footer, LocalBusiness JSON-LD, page shell.
  Output is escaped with `esc()` (`:6-13`), except the JSON-LD (section 4, #12). Good rule to keep: gallery
  and testimonials are left out entirely when empty, never filled with fake placeholders (`:166`, `:180`).
- Theme (`theme.js:37-51`): ink, paper, slate and line colours stay fixed. Only primary and accent vary, and
  they are validated as hex (`:28-30`). primaryDim = primary mixed 92% towards white. primaryDark = primary
  mixed 28% towards black. This is a small, sensible token system to port.

### 6.8 Logo generator (`assets/logo-gen-engine.js`)

- Pure functions, UMD wrapper so it runs in browser and Node (`:6-12`).
- 6 styles (`:42-123`): monogram-square, monogram-circle, dropcap, interlock (two rings, no letters), spiral
  (direction from a name hash, `:33-40`, `:94-95`), hexagon.
- Initials: first letters of the first 2 words, or the first 2 letters of a single word (`:19-24`).
- Text is escaped (`:14-17`). Colours must be 6-digit hex or fall back to defaults (`:129-131`, `:138-142`).
- Limits: text uses system or web fonts (Poppins, Georgia), so SVG and PNG output depends on fonts the viewer
  has. PNG export renders at 512 px from an `<img>` (`logo-generator.html:192-213`), where web fonts are not
  available. Save logo parameters, not raw SVG, and regenerate. That also removes XSS #5.

### 6.9 QR generator (`qr-tool.html:140-174`)

- Library: qrcodejs 1.0.0 from cdnjs, error correction level H, 220 x 220 px (`:10`, `:185-192`). 220 px is
  small for print. Replace it with a maintained, pinned, self-hosted library (my choice, not decided).
- Payload builders worth porting:
  - WhatsApp: `https://wa.me/<digits>?text=<encoded>` (`:143-148`)
  - UPI: `upi://pay?pa=<id>&pn=<name>&am=<amount>&cu=INR` (`:151-161`); add amount format checks
  - vCard 3.0 with FN, ORG, TEL, EMAIL (`:164-168`); values are not escaped for `,` `;` `\` and lines use `\n`, not CRLF
  - Google review link, plain URL and free text are passed through unchanged (`:149-150`, `:162-163`, `:169-170`)

### 6.10 Review templates (`review-templates.html:107-114`)

- 6 built-in **response** templates for replying to reviews: General/Positive, General/Food Quality,
  Zomato/Packaging-Delivery, Swiggy/Packaging-Delivery, Google/Service, General/Mixed-Neutral.
  Placeholders are `[Name]`, `[Business Name]`, `[contact]`, `[positive part]` and `[the concern]`.
- There are **no review-request templates** (asking customers to leave a review), which is what the brief
  lists. The only request aid is the Google Review QR type. Studio needs both, plus WhatsApp message
  templates.

### 6.11 Competitor snapshot method (`competitor-snapshot.js`)

- Adds `https://` when no scheme is given (`:17-19`), runs `analyzeWebsite` on one URL (`:22`), maps the
  score to 4 verdict bands (`:24-27`). No storage and no side-by-side comparison. Despite the name, it is a
  single-site audit. Merge it into Studio's SEO/website audit utility.

---

## 7. Data model implied by the tools (as it exists today)

There is **no Client entity**. Client identity is copied as free text into invoices and projects. The only
link is an optional `leadId` on invoices (set from the UI, `invoices.html:332`). Projects and logos have a
`leadId` field that no UI sets.

**Lead** (`find-leads.js:102-114`, `:27-29`; `leads-store.js:82-83`)

| Field | Type | Source |
|---|---|---|
| id | string (Google `place_id`) | Google |
| name, address, phone, website | string | Google |
| category | string (the search text) | User |
| rating, reviewCount | number or null | Google |
| score | 0-100 | Analyzer |
| signals | string[] | Analyzer |
| suggestedPlatforms | string (comma list; empty if the lead has a website) | Platform map |
| status | New / Contacted / Interested / Converted / Not Interested | User |
| foundAt, lastSeenAt, statusUpdatedAt | ISO timestamp | Server |

No notes, follow-up date or owner fields exist yet. The brief wants them.

**Invoice** (`invoices.js:124-142`)

| Field | Type |
|---|---|
| id | `inv_<ms>_<rand>` |
| invoiceNumber | `AA-INV-0001` |
| invoiceType | Quote / Deposit Invoice / Final Invoice / Full Payment Invoice / Custom |
| clientName, clientPhone, clientEmail | string |
| leadId | string or null |
| lineItems | `[{ description, qty, unitPrice }]` (not type-checked) |
| discountPct, taxPct | number |
| subtotal, discountAmt, taxAmt, total | number, rounded to 2 dp |
| amountPaid | number (no UI) |
| status | Draft / Sent / Paid / Overdue / Cancelled |
| dueDate | `YYYY-MM-DD` string or "" |
| notes | string |
| createdAt, updatedAt | ISO timestamp |

**Project** (`projects.js:56-70`, `:48`)

| Field | Type |
|---|---|
| id | `proj_<ms>_<rand>` |
| client | string |
| contact | string (phone or email, free text) |
| projectType | Website / Platform Onboarding / Ads Setup / Growth Retainer / Other |
| package | Starter / Growth / Custom / Add-on only |
| price | number (not cast on create) |
| status | 9 pipeline stages (`projects.js:10`) |
| leadId | string or null (no UI) |
| notes | string |
| checklist | `[{ task, done }]` |
| created | `YYYY-MM-DD` |
| due | string (no UI) |
| createdAt, updatedAt | ISO timestamp |
| (any other field) | possible through the mass-assignment merge at `:48` |

**Logo** (`logo-library.js:37-46`): id, businessName, style, primaryColor, accentColor, svg (raw string),
leadId (no UI), createdAt.

**Review template** (`review-templates.js:35-41`): id, platform, scenario, text, createdAt.

**Site spec** (not stored; `site-builder.html:339-359`, `build-engine.js:24-36`): businessName, category,
package, primaryColor, accentColor, domain, contact {phone, whatsapp, email, address}, content {tagline,
about, services [{name, description}], testimonials [{quote, author}], gallery [label]}, addons (read but
never used).

**Browser storage**: sessionStorage `aa_gate_passed` (all pages), sessionStorage `aa_handoff_lead` (full lead
JSON, removed once used, `site-builder.html:266`), localStorage `aa_sidebar_collapsed`.

---

## 8. Verdict per tool

| Tool / file | Verdict | Reason |
|---|---|---|
| Lead Finder (`leads-tool.html`, `find-leads.js`, `leads-store.js`) | Rewrite | The idea and flow are right. Storage, auth, Places terms, cost control and XSS all need redoing. Port the merge-by-`place_id` and platform map (with whole-word matching). |
| `lib/website-analyzer.js` | Port (with fixes) | Clear, reusable scoring. Add an SSRF guard, body size and time caps, status and redirect handling, a robots.txt check and the fixes in 6.1, plus tests. |
| Site Builder (`site-builder.html`, `generate-site.js`, `lib/build-engine.js`, `lib/components.js`) | Rewrite | The spec -> files engine is a good design, but string templates should become `/templates` built from the module library. Keep the spec shape and the "omit empty sections" rule. Fix JSON-LD escaping, the reveal bug, the CDN dependencies, and the missing consent and notice. |
| `lib/site-templates.js` | Port (content) | The copy for 3 verticals is usable seed content. Remove the unchecked trust claims and add the other 3 verticals. |
| `lib/theme.js` | Port | Small, correct colour maths and a sensible fixed-neutral token model. |
| `lib/pricing-data.js` | Port (merge) | Move into the single business-data file after reconciling it with `pricing.html` (6.5). |
| Invoicing (`invoices.html`, `invoices.js`) | Rewrite | The totals maths and INR formatting are fine. Numbering is not atomic and there is no quote series, no GST fields, a lossy deposit flow and an XSS sink. |
| Projects (`projects.html`, `projects.js`) | Rewrite; port stages and checklists | The pipeline matches the brief exactly and the checklists are valuable. The code has mass assignment, XSS and no client entity. Reword the KYC step. |
| Dashboard (`internal-dashboard.html`) | Drop | Trivial counts page. Studio's home view replaces it. |
| QR Generator (`qr-tool.html`) | Port the payload builders; swap the library | The payload formats are useful. Replace the unmaintained CDN library with a pinned, self-hosted one. |
| Logo Generator (`logo-generator.html`, `assets/logo-gen-engine.js`, `logo-library.js`) | Port the engine; rewrite the library | The engine is pure, deterministic and escapes its input. Store parameters instead of raw SVG. |
| Competitor Snapshot (`competitor-snapshot.html`, `.js`) | Rewrite (merge into the website audit utility) | It is a thin wrapper around the analyzer, with SSRF and no auth. |
| Review Templates (`review-templates.html`, `.js`) | Rewrite; port the 6 texts | Small tool. The Copy button is broken, there is an XSS sink, and it lacks the review-request and WhatsApp templates the brief asks for. |
| Admin shell (`assets/admin-shell.js`) | Drop | Studio gets its own shell (VS Code-style tabs per the brief). |
| Passcode gates (all 9 pages) | Drop | They are not access control. Replace with Supabase Auth + MFA and server-side checks. |

---

## Not verified (needs a run or an outside check)

- Whether https://aacreations.netlify.app currently serves these functions, and what data its Blobs stores
  hold. Not checked, on purpose.
- Note B (`connectLambda`): confirm on a deploy preview.
- The Netlify function time and response size limits for this site's plan (10 s and 6 MB are my
  understanding).
- Whether the legacy Places API can still be enabled for the owner's Google Cloud project, current Places
  pricing, the free usage per SKU, and the exact storage and attribution terms.
- `npm audit` results for the declared dependencies (no lockfile exists).
- The review-template Copy bug and the XSS payloads were worked out from the code and HTML parsing rules,
  not run in a browser.
