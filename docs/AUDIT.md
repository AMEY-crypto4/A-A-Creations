# Phase 0 audit: legacy site v1

Date: 2026-11-22. Phase 0 deliverable, draft for the owner's review.

This answers the brief's first request: report "what exists, what is placeholder, and what is
missing" (`docs/BRIEF.md:31-35`).

**Sources.** Three working notes hold the full evidence:
`docs/audit/notes/01-public-pages.md` (note 01), `docs/audit/notes/02-pricing-legal.md` (note 02) and
`docs/audit/notes/03-internal-tools.md` (note 03). I spot-checked the main claims against the legacy
files on 2026-11-22 (contact placeholders, the passcode count, the invented work section, the form
fields, `netlify.toml`, `robots.txt`, the KYC checklist step, the XSS sinks, the missing
`connectLambda` call, JSON-LD fields). All of them held.

**Citation convention.** File names are relative to `legacy/site-v1/` unless they start with
`docs/`. So `index.html:96` means `legacy/site-v1/index.html` line 96, and
`netlify/functions/invoices.js:48` means `legacy/site-v1/netlify/functions/invoices.js` line 48.
"Note 02 I15" means item I15 in note 02.

**Limits.** Nothing was run. No page was opened in a browser, no function was called, and the live
site was not checked. "Unverified" and "unknown" mean exactly that. This is engineering work, not
legal or tax advice.

---

## 1. Summary

- **Secret found.** A shared passcode is hard-coded in plain text in all 9 internal tool pages (for
  example `leads-tool.html:168`; full list in §7, SEC-02). It is in this repo's git history (commit
  `c215dae`). The repo has no git remote, so it has not been pushed from here. Anyone who views the
  page source of a deployed copy can read it. Treat it as exposed. Never reuse it. If you use it
  anywhere else, change it there. The value is not repeated in any audit file.
- **No server function checks who is calling.** All 8 functions in `netlify/functions/` are open. If
  this version is deployed, anyone can read, change and delete every stored lead, invoice (client
  names, phones, emails, amounts) and project, and can spend your Google Places quota. Whether it
  is deployed at https://aacreations.netlify.app is unknown. Please check (§10, Q1).
- **No security headers.** `netlify.toml` sets only `X-Robots-Tag` on the tool pages (`:5-48`).
  There is no CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy or frame-ancestors.
  `publish = "."` (`netlify.toml:2`) probably publishes the function source too. `robots.txt:3-11`
  lists every internal tool URL.
- **Invented content.** The Home page and the Work page show 6 "businesses we've upgraded"
  (`index.html:246-253`, `work.html:96-109`). The hero labels a made-up "Kline & Sons Plumbing" as
  "Rebuilt by A&A Creations" with a "2.1s load time" chip (`index.html:112-118`). Growth carries a
  "Most picked" badge although no sales exist (`index.html:207`, `pricing.html:130`). All of this
  must go or be labelled as an illustration.
- **Unsourced numbers.** "Over 60% of local searches happen on a phone" (`index.html:166`), "8+
  seconds… won't wait past 3" (`index.html:168`), "under 2.5 seconds" (`index.html:183`), and
  "agencies in India typically charge ₹80,000–₹3,00,000" (`index.html:195`, `pricing.html:111`,
  `faq.html:118`). Keep them only if you can cite a source. No testimonials, ratings, client logos,
  awards or "DPDP compliant" / "fully secure" wording were found.
- **Old contact placeholders are not present.** `hello@aacreations.com`, `+91 XXXXX XXXXX` and
  `aacreations.example` do not appear anywhere in `legacy/site-v1/`. The real email and phone are
  used everywhere, with one exception: the form error alert gives a **wrong address,
  `aacreations@gmail.com`** (`assets/main.js:29`).
- **The main conversion path cannot work.** The audit form asks only for a business name and a
  website (`contact.html:111-112`). It has no email or phone field, yet promises "a free audit and
  a fixed quote within 24 hours" (`contact.html:97`). The script shows "Thanks!" even when the POST
  fails (`assets/main.js:23-27`).
- **No DPDP controls exist yet.** No notice at collection, no consent checkbox, no consent record,
  no withdrawal route, no retention periods, no grievance officer, no Cookie Policy, Grievance
  Redressal or About page. The privacy and terms pages call themselves a "general template"
  (`privacy.html:135`, `terms.html:148`).
- **Pricing copy contradicts itself in 33 places** (note 02 §4). The worst: AI search visibility is
  "standard, not an upsell" (`index.html:179`) but sold at ₹3,999 (`pricing.html:196`); Custom
  "includes" online payments (`pricing.html:152`) but the Features table says "Add-on"
  (`features.html:188`); Terms bill extra revisions at a rate "listed on our Pricing page" that is
  not there (`terms.html:115`). I changed no prices. Each item is listed in §6 for you to decide.
- **Brief conflict on ID documents.** The Projects "Platform Onboarding" checklist says "Collect KYC
  documents (FSSAI, PAN, GST, bank details, Aadhaar)" (`projects.html:194`). The brief says not to
  collect Aadhaar, PAN or bank numbers and to stop and ask (`docs/BRIEF.md:128-129`). This needs
  your decision before Studio or the Zomato/Swiggy service is rebuilt (§10, Q11).
- **The internal tools hold good ideas but unsafe code.** Worth porting: the 0-100 "outdated
  website" score, the platform map, the 9-stage pipeline (it matches the brief exactly), the
  checklists, the theme maths and the logo engine. Every tool needs a rewrite for auth, storage and
  stored XSS (logo library, review templates, invoices, projects), and Competitor Snapshot is an
  open SSRF proxy. Saving probably fails today in all Blobs-backed tools (no `connectLambda` call;
  unverified).
- **Third parties on every page.** Google Fonts and GSAP from cdnjs load render-blocking, with no
  SRI (lines 16-18 and 44-45 of each page). They send visitor IPs to Google and Cloudflare. With
  JavaScript off, every page stays invisible (`assets/style.css:368-369`).

---

## 2. Which source copy was used and why

| Copy | Location | Date | Contents | Status |
|---|---|---|---|---|
| Desktop "New folder" | Copied into `legacy/site-v1/` (commit `c215dae`) | 2026-08-19 | 8 public pages, 9 internal tool pages, `assets/` (8 files), `netlify/functions/` (8 functions, `package.json`, 6 files in `lib/`), `netlify.toml`, `robots.txt`, `sitemap.xml` | **Used.** The owner chose it as the content and pricing source of truth. |
| `aa-creations-suite/website` | `C:/External Projects/aa-creations-suite/website` (outside this repo) | 2026-11-18 | The same copy, but 7 pages (no Work page) and the placeholder domain `aacreations.example` | Not used |
| Downloads copies | Downloads folder (outside this repo) | Older | Earlier versions | Superseded |

Why this copy:
1. The owner chose it.
2. It is the only copy with the 8 pages the brief describes (`docs/BRIEF.md:31`).
3. It uses a working-style domain, `https://aacreations.netlify.app` (5 times per page, plus
   `robots.txt:13` and 8 URLs in `sitemap.xml`). The newer copy went back to a placeholder domain.
4. It includes the internal tools and functions, which the Studio audit needs.

What I checked in this repo: 17 HTML files (8 public, 9 internal), the 8 asset files, 8 function
files plus `package.json` and 6 `lib/` files, and the 3 config files. The comparison with the other
copies comes from the project context for this audit. I did not reopen those copies, because they
are outside the repo.

---

## 3. What exists: public site

| Page or file | What it has | Verdict |
|---|---|---|
| Shared shell (all 8 pages) | Head with title, meta, OG and Twitter tags, canonical, data-URI favicon, Google Fonts, LocalBusiness JSON-LD and GSAP from cdnjs (`index.html:4-45`). 13-icon SVG sprite (`:48-62`). Nav with 6 links and a "Get a free audit" CTA (`:63-91`). Footer with the correct email and phone (`:280-281`), Site and Legal columns and a static "© 2026" (`:302`). WhatsApp button (`:309-311`). About 130 lines are copy-pasted into every page. Nothing is templated. | Keep the content. Rebuild as one layout fed by one config file. |
| `index.html` (Home) | Hero "Your website is still stuck in 2014. Let's fix that." (`:93-102`). Before/after slider with a fictional business (`:104-143`). Trust strip (`:147-154`). Six "signs" cards (`:156-172`). "What you get" (`:174-188`). Pricing teaser (`:190-226`). Four-step process (`:228-241`). Invented "Recent work" (`:243-257`). CTA band (`:259-269`). | Keep the hero, signs, process and CTA copy. Rework the slider as a labelled illustration. Remove the work cards, the "Most picked" pill and the unsourced numbers. |
| `features.html` | Three feature groups (`:101-131`). "Not just websites" onboarding services (`:133-150`). "Beyond the launch" growth services (`:152-169`). 11-row package comparison (`:171-197`). CTA (`:199-206`). | Keep the taxonomy and the service lines. Rework the "included as standard" claims (§6). Generate the table from the pricing data file. |
| `pricing.html` | 3 package cards (`:113-160`). Comparison table (`:170-181`). 6 popular add-ons plus 5 "also available" items (`:189-201`). 5 onboarding services (`:205-220`). 5 growth services (`:223-238`). Guarantee cards (`:248-250`). INR/USD toggle (`:98-100`, logic in `assets/main.js:151-163`), with every USD figure typed by hand. | Keep every name, price and description as is until the owner resolves §6. Move all of it into one data file. Compute USD from one stated rate. |
| `work.html` | Banner whose lede is a developer note (`:96-97`). 6 invented project cards with "Add screenshot" tiles (`:101-112`). CTA "Want your business featured here next?" (`:117`). | Rework into an honest empty state. Keep the CTA line. |
| `faq.html` | 7 questions (`:103-132`). JS accordion (`assets/main.js:129-149`). CTA "we reply within 24 hours" (`:139`). No FAQPage JSON-LD. | Keep near-verbatim with the fixes in note 02 §5. Add FAQPage JSON-LD and the missing pre-sale questions (refunds, delays, account ownership, data handling). |
| `contact.html` | Banner (`:93-99`). Netlify form `audit-request` with two fields (`:108-118`). Contact cards: email link, phone as plain text, hours, "Based in" (`:123-131`). The inline 3-column grid (`:125`) will probably clip at 360 px (verify). | Keep the headlines. Rework the form (fields, labels, consent, server function). Make the phone a `tel:` and WhatsApp link. |
| `privacy.html` | Titled "Privacy Policy", "Last updated: July 2026" (`:96-97`). 10 short sections (`:105-133`). "General template" disclaimer (`:135`). | Rewrite as a Privacy Notice. Keep only the lines in §9 that stay true. |
| `terms.html` | 13 clauses (`:105-146`). "General template" disclaimer (`:148`). | Keep most clauses (§9). Rework clauses 3, 5, 6, 8, 10 and 12. Add the missing clauses (note 02 §7.1). Needs legal review. |
| `assets/style.css` | 12 colour and radius tokens (`:1-14`), plus 39 more hard-coded hex colours. Fredoka and JetBrains Mono. Many animations (`:368-520`). | Keep the palette. Rebuild as a tokens file. |
| `assets/main.js` | Form submit (`:13-31`), scroll bar, hero blobs and spotlight, nav toggle (`:63-67`), slider (`:79-110`), reveal (`:113-126`), FAQ (`:129-149`), currency toggle (`:151-163`). | Rewrite. Bugs are in §7. |
| `assets/premium-animations.js` | GSAP hero entrance, parallax, staggers, "magnetic" buttons, an infinite float and a nav shrink (`:16-112`). Exits early under reduced motion (`:10-11`). | Drop. Build a lighter motion layer. |
| `assets/logo-mark.svg`, `assets/logo-horizontal.svg` | Mark: dark tile, amber and cobalt squares and an up-right arrow. The horizontal file uses live text with a Comic Sans fallback (`logo-horizontal.svg:7-8`). Neither file is referenced by any page. | Keep the mark concept. Redo the files with outlined text. |
| `assets/og-image.png` | 1200 × 400 px. It uses a different "&" logo, not the mark. | Redo at 1200 × 630 with the real mark. |
| `robots.txt` | `Allow: /`, a `Disallow` for each of the 9 tool pages (`:3-11`), a sitemap line (`:13`). | Rework. Do not list internal URLs. |
| `sitemap.xml` | The 8 public URLs. No `lastmod`. | Keep the pattern. Generate it at build time. |
| `netlify.toml` | `publish = "."` (`:2`), functions folder (`:3`), `X-Robots-Tag` on the tool pages only (`:5-48`). No redirects and no 404 page. | Rewrite: publish a build folder only, add the full header set. |

---

## 4. What exists: internal tools and functions

Status comes from reading the code. Nothing was run. There are no tests.

| Tool | Files | What it does | Status | Verdict |
|---|---|---|---|---|
| Lead Finder | `leads-tool.html`, `netlify/functions/find-leads.js`, `netlify/functions/leads-store.js`, `netlify/functions/lib/website-analyzer.js` | Google Places Text Search and Place Details by category and location. 0-100 "outdated website" score. No-website flag. Suggested listing platforms. Saved leads with 5 statuses, bulk actions, CSV export, handoff to Site Builder. | Partly works. Search and scoring should work with a valid key. Saving probably fails (see the Blobs note below) while the UI still says "Saved to your database" (`leads-tool.html:259-260`). Large searches can pass the function time limit (note 03, note C). | **Rewrite.** Port the analyzer (with the fixes in note 03 §6.1), the merge by `place_id` and the platform map (with whole-word matching). |
| Site Builder | `site-builder.html`, `netlify/functions/generate-site.js`, `lib/build-engine.js`, `lib/components.js`, `lib/site-templates.js`, `lib/theme.js` | Form to site spec to a 1, 3 or 4-page static site as a zip, with a live preview | Generation works. The lead picker depends on Blobs. Generated sites hide their sections if GSAP fails to load (`lib/components.js:102-106`, `:247-273`). | **Rewrite** as `/templates` built from the module library. Port the spec shape, `theme.js`, the vertical copy and the "omit empty sections" rule (`lib/components.js:180`). |
| Invoicing | `invoices.html`, `netlify/functions/invoices.js`, `lib/pricing-data.js` | Quotes and invoices, price quick-add, discount %, one tax %, deposit and final types, statuses, print to PDF | Probably broken (Blobs). Price quick-add works because it returns before any Blobs call (`invoices.js:55-57`). | **Rewrite.** Port the totals maths, INR formatting, document types and statuses. |
| Projects | `projects.html`, `netlify/functions/projects.js` | 9-stage pipeline, price, notes, checklists per project type, pipeline stats | Probably broken (Blobs) | **Rewrite.** Port the stages (`projects.js:10`) and checklists (`projects.html:192-232`). Reword the KYC step. |
| Dashboard | `internal-dashboard.html` | 5 counts and links | Partly works. Counts show "-" if the functions fail. | **Drop.** Studio's home view replaces it. |
| QR Generator | `qr-tool.html` | QR codes for WhatsApp, Google review link, UPI, URL, vCard and text. PNG download. | Works. Uses qrcodejs 1.0.0 from cdnjs (`:10`). The form is empty after a reload until a tab is clicked (`:89-92`). | **Port** the payload builders (`:140-174`). Swap the library for a pinned, self-hosted one. |
| Logo Generator | `logo-generator.html`, `assets/logo-gen-engine.js`, `netlify/functions/logo-library.js` | 6 SVG logo styles from a name and 2 colours. SVG and PNG download. Saved library. | Generation works. The library probably fails (Blobs). Enter on the passcode box runs the wrong function (`logo-generator.html:111`). | **Port** the engine. **Rewrite** the library to store parameters, not raw SVG. |
| Competitor Snapshot | `competitor-snapshot.html`, `netlify/functions/competitor-snapshot.js` | Scores one URL with the analyzer | Works. Open SSRF proxy (§7, SEC-04). | **Rewrite** and merge into Studio's website audit utility. |
| Review Templates | `review-templates.html`, `netlify/functions/review-templates.js` | 6 built-in review **response** templates plus custom ones | Built-ins display. The Copy button is broken for every template (`review-templates.html:146`). Custom saves probably fail. | **Rewrite.** Port the 6 texts. Add review-request and WhatsApp templates. |
| Admin shell | `assets/admin-shell.js` | Left sidebar on tool pages | Works | **Drop.** |
| Passcode gates | All 9 tool pages | Client-side shared passcode | Not access control (§7) | **Drop.** |

### Functions

| Function | Methods | Storage (Netlify Blobs store / key) | Auth check |
|---|---|---|---|
| `find-leads.js` | any | `aa-leads` / `all-leads` | None |
| `leads-store.js` | GET, POST, DELETE | `aa-leads` / `all-leads` | None |
| `generate-site.js` | GET, POST | none | None |
| `invoices.js` | GET, POST, DELETE | `aa-invoices` / `all-invoices`, `invoice-counter` | None |
| `projects.js` | GET, POST, DELETE | `aa-projects` / `all-projects` | None |
| `logo-library.js` | GET, POST, DELETE | `aa-logos` / `all-logos` | None |
| `review-templates.js` | GET, POST, DELETE | `aa-review-templates` / `custom-templates` | None |
| `competitor-snapshot.js` | any | none | None |

Notes on the functions:
- **Storage pattern.** Each store keeps the whole dataset as one JSON array under one key. Every
  write reads, changes and rewrites the full array (for example `leads-store.js:77-84`). Two writes
  at once lose one of them.
- **Probable Blobs blocker (unverified).** Every function uses the Lambda-style
  `exports.handler = async (event)`. None calls `connectLambda(event)`; a search of `netlify/` finds
  no such call. Per the `@netlify/blobs` README (as read for note 03), that makes `getStore()`
  throw in this mode. Confirm on a deploy preview.
- **Dependencies.** `@netlify/blobs ^8.0.0` and `jszip ^3.10.1` with caret ranges and no lockfile
  (`netlify/functions/package.json`). `npm audit` was not run.
- **Data model.** There is no Client entity. Client names and contacts are copied as free text into
  invoices and projects (note 03 §7).

---

## 5. What is placeholder or unverifiable

### 5.1 Old contact placeholders

| Item | Present in `legacy/site-v1/`? | Evidence | Action |
|---|---|---|---|
| `hello@aacreations.com` | **No** | Search of every file on 2026-11-22: 0 matches | None needed. Keep it out of the rebuild. |
| `+91 XXXXX XXXXX` (or any `XXXXX`) | **No** | 0 matches | None needed |
| `aacreations.example` | **No** | 0 matches. It exists only in the 2026-11-18 copy. | None needed |
| Wrong email `aacreations@gmail.com` | **Yes, once** | `assets/main.js:29`, in the form error alert | Replace with aacreations114119201@gmail.com. Users would otherwise write to a stranger's inbox. |
| Real email and phone | Yes, correct | Footer on every page (`index.html:280-281`), contact cards (`contact.html:126-127`), JSON-LD (`index.html:20-43`), `privacy.html:121`, `:133`, WhatsApp link (`index.html:309`) | Keep. Put them in the single config file. |
| Phone shown but not clickable | Yes | `contact.html:127` (plain text, no `tel:` or `wa.me`) | Make it a link |

### 5.2 Invented content: remove, or label as an illustration

| Item | Where | Action |
|---|---|---|
| "Recent work" eyebrow and "A few businesses we've upgraded" | `index.html:246-247`, `work.html:96` | Remove. Replace with an honest "be our first case study" state. |
| 6 project cards (plumbing co., café, jewelry store, accounting firm, salon, tutoring center) with "Add screenshot" tiles | `index.html:251-253`, `work.html:104-109` | Remove |
| Work page meta "See examples of outdated business websites rebuilt by A&A Creations…" | `work.html:7`, `:9` | Rewrite |
| Developer notes shown to the public: "Case studies fill in here as projects wrap…" | `index.html:248`, `work.html:97` | Replace with a designed empty state |
| "Rebuilt by A&A Creations" over "Kline & Sons Plumbing" | `index.html:112-113` | Label the whole slider as an illustration. Use an example business that is clearly fictional. |
| "2.1s load time" chip | `index.html:118` | Remove |
| Slider mock text: "EST. 2009", "Visitors: 004,213", "Best Viewed in IE6", "yourbusiness.com", "klineplumbing-site.old.com", fake "Book a service" button | `index.html:109`, `:120`, `:126`, `:129-136` | Keep only inside a labelled illustration, hidden from screen readers |
| "Most picked" badge on Growth | `index.html:207`, `pricing.html:130` | Remove, or owner decides on "Recommended" (§6, I32) |
| "Old sites without structured content don't get surfaced there at all." | `index.html:169` | Remove (absolute claim that is not true) |
| "Structured data so ChatGPT and Google AI Overviews can find you" / "…so AI assistants recommend you" | `index.html:184`, `features.html:125`, `pricing.html:196` | Reword. It promises an outcome nobody controls, and it conflicts with `terms.html:137`. |
| Generator default trust points "Licensed & experienced", "Trained, experienced staff" | `netlify/functions/lib/site-templates.js:24`, `:62` | Make these client-confirmed fields, never defaults |

### 5.3 Claims that need evidence or owner confirmation

| Claim | Where | Action |
|---|---|---|
| "Over 60% of local searches happen on a phone." | `index.html:166` | Cite a current source, or drop the number |
| "…can take 8+ seconds to load. Most visitors won't wait past 3." | `index.html:168` | Cite or soften |
| "Customers increasingly ask ChatGPT or Google's AI Overviews…" | `index.html:169` | Cite or soften |
| "agencies in India typically charge ₹80,000–₹3,00,000" | `index.html:195`, `pricing.html:111`, `faq.html:118` | Cite a source, or remove (note 02 I33) |
| "Every build includes the fundamentals agencies charge extra for" | `index.html:178` | Unverifiable claim about competitors. Owner to decide on rewording. |
| WhatsApp "where most Indian customers actually want to reach you" | `features.html:126` | Cite or soften ("many customers prefer") |
| "Most pages load in under 2.5 seconds." | `index.html:183`, `features.html:115` | Back with Lighthouse data from real builds, or say "built for fast loading" |
| "fast, modern sites that actually bring in customers" | `index.html:97` | Outcome promise. Soften. |
| "Accessible by default" | `features.html:109` | The legacy site fails several checks itself (note 01 §7). Keep only once builds pass an audit. |
| "Every site we ship is checked against this list before it goes live." | `features.html:97` | True only once the Studio launch checklist exists |
| "Launch in 5–14 days, typically"; meta and JSON-LD "launch in days" | `index.html:150`, `index.html:7`, JSON-LD on every page | Owner to confirm. Custom is 3–4 weeks (`pricing.html:176`). |
| Delivery times 5–7 days, 10–14 days, 3–4 weeks | `index.html:202`, `:211`, `pricing.html:118`, `:134`, `:176` | Owner to confirm |
| "reply within 24 hrs" / "We reply within 24 hours" | `index.html:101`, `contact.html:7`, `:97`, `:117`, `:126`, `faq.html:139` | Owner to confirm. Clashes with Mon–Sat hours (I31). |
| "Mon–Sat, 10am–7pm IST" | `contact.html:127` | Owner to confirm |
| "India — … across the country, and internationally on request"; footer "building for businesses everywhere" | `contact.html:128`, `index.html:275` | Owner to confirm. Conflicts with JSON-LD `areaServed` "Mumbai" (`index.html:35`). |
| JSON-LD address "Mumbai, Maharashtra, IN" | `index.html:31` (same on every page) | Unverified. Owner to confirm the city and whether any address may be published. |
| JSON-LD `priceRange` "₹7,999 - ₹34,999" | `index.html:39` | Inaccurate: Custom is "From ₹34,999" and monthly plans fall outside it |
| Business name "A&A Creations" as a registered name | All pages, `terms.html:106` | Unknown. Owner to supply legal identity. |
| Canonical domain `aacreations.netlify.app` (49 uses in the 8 pages, `robots.txt:13`, 8 in `sitemap.xml`) | All pages | Unverified whether the owner controls this subdomain. Take it from one config value. |
| "…online and taking orders or enquiries this week" | `features.html:138` | Depends on Google, Zomato and Swiggy approvals. Owner to confirm. |
| "Google Business Profile sync" | `features.html:124` | Implies an automated sync that does not exist. Reword to "setup and consistency check" unless one is built. |
| GBP "Claimed, verified, and optimized"; "address kept private if you work from home" | `features.html:141`, `pricing.html:213` | Google controls verification and address rules. Reword. |
| Zomato & Swiggy "compliance document handling" / "compliance handling… both platforms live" | `features.html:143`, `pricing.html:216` | Owner decision (§10, Q11). Platforms control approval, and the documents conflict with the brief. |
| "send you a short video walking through…" | `index.html:235` | Owner to confirm the process |
| "a live preview link so you can comment directly on it" | `index.html:237` | Needs a real commenting tool. Netlify deploy previews alone may not give clients comments without accounts (unverified). |
| "privacy-respecting analytics" | `privacy.html:118` | Describes nothing installed (no analytics script found). Remove or name a tool. |

### 5.4 Template text, missing identity and dead ends

| Item | Where | Action |
|---|---|---|
| "Last updated: July 2026" (month only, no version) | `privacy.html:97`, `terms.html:97` | Exact date plus a version id stored with each consent record |
| "General template… does not constitute legal advice" | `privacy.html:135`, `terms.html:148` | Replace. Do not swap it for a compliance claim. |
| No legal name, entity type, registered address, GSTIN or Udyam number | All pages; invoice print header `invoices.html:454` | Owner to supply (§10, Q6) |
| Jurisdiction "the courts where A&A Creations is based" | `terms.html:143` | Owner to name the city |
| No grievance officer (name, role, contact, timeline) | Not present | Owner to supply (§10, Q7) |
| "Ask for the full list" of add-ons | `pricing.html:201` | No such list is published. Owner to supply or remove. |
| "the pricing workbook" | `netlify/functions/lib/pricing-data.js:3` | Not in the repo. Owner to say whether it exists and differs. |
| JSON-LD `"sameAs": []` | `index.html:41` (every page) | Remove until real profiles exist |
| Hard-coded "© 2026" | `index.html:302` (every page) | Generate the year |
| No `TODO(real-content)` markers anywhere | Search of all files: no `TODO` or `FIXME` | The rebuild must mark every placeholder this way (`docs/BRIEF.md:41-42`) |
| Unused logo files | `assets/logo-horizontal.svg`, `assets/logo-mark.svg` | Redo and use them (§3) |
| No custom 404 page | none | Add one |

### 5.5 Internal-tool placeholders (input hints and fallbacks, not public copy)

| Item | Where | Action |
|---|---|---|
| "Spice Route Cafe" | `invoices.html:118` | Fine as a hint. Do not seed real records with it. |
| "+91 98765 43210" | `invoices.html:122`, `site-builder.html:129-130` | Fine as a hint |
| "client@example.com" | `invoices.html:123` | Fine as a hint |
| "https://REPLACE-WITH-YOUR-DOMAIN.com" | `netlify/functions/lib/build-engine.js:146` | Generated sitemaps ship it if the domain is blank. Fail the build instead. |
| vCard placeholder is the owner's own name and contact | `qr-tool.html:116-119` | Fine. Note it in the data map. |
| Owner's email in the analyzer's User-Agent | `netlify/functions/lib/website-analyzer.js:8` | Not a secret, but every scanned site sees it. Owner to decide on a generic contact. |

---

## 6. Inconsistencies in pricing and terms

From note 02 §4. Severity: **High** = a customer could be misled or billed wrongly. **Med** = the copy
contradicts itself. **Low** = wording or data hygiene. Every resolution is **owner to decide**. I did
not change any price. Once decided, each value lives once in the single business-data file, so
Home, Features, Pricing, FAQ, Terms and Studio cannot disagree again.

| # | Item | Value A | Value B | Sev | Resolution |
|---|---|---|---|---|---|
| I1 | Extra revision round rate | Terms: billed at "the add-on rate listed on our Pricing page" (`terms.html:115`) | No rate on any public page. Internal only: ₹1,499 (`pricing-data.js:17`). | High | Owner to decide: publish a rate (₹1,499 or other), or change the Terms wording. |
| I2 | AI search visibility | "as standard, not an upsell" (`index.html:179`); "Everything included" (`features.html:96`, `:125`) | Add-on for Starter and Growth (`pricing.html:178`, `features.html:187`), sold at ₹3,999 (`pricing.html:196`) | High | Owner to decide: standard on every build, or an add-on. |
| I3 | Online payments in Custom | Custom includes "Online payments / e-commerce" (`pricing.html:152`), "Payments / booking system" (`index.html:220`) | "Add-on" for Custom (`features.html:188`); the generator treats payments as CTA hooks only (`build-engine.js:131-133`) | High | Owner to decide: included in Custom, or an add-on. |
| I4 | Custom page count | "12+" (`pricing.html:174`, `features.html:181`) | Site builder "4 pages" (`site-builder.html:107`), generator builds 4 files (`build-engine.js:134-143`) | High (internal) | Owner to decide the count. Studio follows the data file. |
| I5 | Growth page count | "Up to 6 pages" (`pricing.html:136`, `:174`) | Site builder "3 pages" (`site-builder.html:106`), generator builds 3 (`build-engine.js:122-129`) | Med (internal) | Owner to confirm "up to 6". Studio follows the data file. |
| I6 | Audit and quote turnaround | "free audit and a fixed quote within 24 hours" (`contact.html:97`) | The form collects no email or phone (`contact.html:111-112`) | High | Add contact fields (brief requires them). Owner to decide the turnaround promise. |
| I7 | Data collected vs notice | Notice: "typically your name, business name, phone number, email address" (`privacy.html:106`) | Form collects business name and website only; invoices store phone and email in Blobs (`invoices.js:9`) | Med | Rewrite the notice from `docs/DATA-MAP.md`. No pricing decision. |
| I8 | On-page SEO on Starter | "On-page SEO foundations" included for every site (`features.html:123`, `index.html:179`) | Starter has no Basic SEO (`features.html:186`); Basic SEO Setup ₹2,999 is sold for Starter (`pricing.html:191`, `:195`) | Med | Owner to decide what SEO Starter includes. |
| I9 | Basic SEO on Growth | Growth includes "Basic SEO setup" (`pricing.html:138`) | The add-on can be stacked "onto a Starter or Growth build" (`pricing.html:191`) | Med | Owner to decide: Starter-only add-on, or define what the add-on adds for Growth. |
| I10 | WhatsApp click-to-chat | Included on every site (`features.html:96-97`, `:126`) | Sold as WhatsApp Business Setup ₹1,999 "Click-to-chat button…" (`pricing.html:194`) | Med | Owner to decide: button standard, add-on covers profile and catalog? |
| I11 | Google Business sync | Included for every site (`features.html:124`) | Only the Growth card lists it (`pricing.html:138`); GBP sold at ₹1,999 (`pricing.html:213`) | Med | Owner to decide which packages include it. |
| I12 | Ownership "always" | "You own 100% of the code, always" (`index.html:151`) | Ownership transfers on full payment (`terms.html:128`) | Med | Owner to approve rewording ("once paid in full"). |
| I13 | Ownership scope | "all source code, design files, and content are yours" (`faq.html:106`) | Only project-specific content; third-party assets excluded (`terms.html:128`) | Med | Owner to approve aligning the FAQ to the Terms. |
| I14 | Revisions | Heading "Revisions until it's right" (`pricing.html:250`) | Fixed 1/3/5 rounds (`pricing.html:175`); extra rounds billed (`terms.html:115`) | Med | Owner to approve a new heading. |
| I15 | GST | "GST is added separately if applicable" (`faq.html:126`) | Terms silent on tax (`terms.html:112`); "What's quoted is what's billed" (`pricing.html:248`) | Med | Owner and CA to decide. Depends on GST registration (§10, Q6). |
| I16 | "Not included" list | All "available as add-ons" (`terms.html:131`) | Domain registration, hosting and stock photos are not add-ons; ad budget is paid directly (`pricing.html:232`) | Med | Owner to approve rewording. |
| I17 | Custom delivery time | 3–4 weeks (`pricing.html:176`) | "Launch in 5–14 days, typically" (`index.html:150`); "launch in days" (`index.html:7`, JSON-LD); Terms cites only 5–7 and 10–14 days (`terms.html:125`) | Low | Owner to confirm all three delivery times. |
| I18 | Custom price | "From ₹34,999" (`pricing.html:148`) | Fixed 34999 "(base)" (`pricing-data.js:9`); `priceRange` reads as a maximum (`index.html:39`) | Low | Owner to confirm "from" pricing. |
| I19 | Add-ons missing from the internal list | Social Media Activation, Zomato + Swiggy, Local Directory Listings, Logo & Brand Kit (`pricing.html:215-217`, `:231`) | Not in `pricing-data.js:12-30` | Med | Merge into one data file. Owner to confirm the merged list. |
| I20 | Monthly units | "₹799/mo", "₹2,499/mo" (`pricing.html:199`, `:235`) | Bare 799 and 2499 with no unit (`pricing-data.js:25-26`) | Med | Add a unit field. No price decision. |
| I21 | Odd price | Social Media Activation ₹2,000 (`pricing.html:215`) | Every other price ends in 999; its USD ($24) matches the ₹1,999 items | Low | Owner to decide: ₹2,000 or ₹1,999. |
| I22 | Care Plan tiers | "starting at ₹799/month" (`faq.html:110`) | Only one Care Plan price (`pricing.html:199`) | Low | Owner to decide: one tier, or publish tiers. |
| I23 | Care Plan scope | "ongoing edits and hosting management" (`faq.html:110`) | "Hosting, backups, uptime checks, small edits" (`pricing.html:199`) | Low | Owner to approve one scope text. |
| I24 | Help with missing assets | "we can help fill the gaps" (`faq.html:122`) | Copywriting and logo are paid (`terms.html:131`, `pricing.html:201`) | Low | Owner to approve rewording ("as paid add-ons"). |
| I25 | Add-on names differ | Public names (`pricing.html:196-199`, `:201`, `:213`, `:232`, `:234`) | Internal names (`pricing-data.js:14`, `:16`, `:20-23`, `:25`, `:27`, `:29`) | Low | Owner to pick one name per item. |
| I26 | Package names | Starter / Growth / Custom (`pricing.html:115`, `:131`, `:146`) | "Starter Package" / "Growth Package" / "Custom Package (base)" (`pricing-data.js:7-9`) | Low | Owner to confirm the public names win. |
| I27 | WhatsApp has two descriptions | `pricing.html:194` | `pricing.html:214` | Low | Owner to pick one. |
| I28 | Online payments for Starter | Can be stacked onto Starter (`pricing.html:191`, `:198`) | "—" for Starter (`features.html:188`) | Low | Owner to decide availability. |
| I29 | Custom card note | "scoped after a free audit call" (`pricing.html:149`) | "scoped after a free audit" (`index.html:219`) | Low | Owner to pick one. |
| I30 | Area served | `areaServed` "Mumbai" (`pricing.html:35-38`) | "across the country, and internationally" (`contact.html:128`) | Low | Owner to decide (§10, Q8). |
| I31 | Reply time vs hours | "we reply within 24 hours" (`faq.html:139`, `contact.html:117`, `:126`, `index.html:101`) | Hours Mon–Sat, 10am–7pm IST (`contact.html:127`) | Low | Owner to decide, e.g. "within one working day". |
| I32 | "Most picked" badge | `pricing.html:130`, `index.html:207` | No sales exist yet | Med | Remove, or owner approves "Recommended". |
| I33 | Agency price range | ₹80,000–₹3,00,000 (`pricing.html:111`, `index.html:195`, `faq.html:118`) | No source | Med | Owner to supply a source, or remove. |

Other terms gaps (no price decision, but owner and lawyer input needed), from note 02 §7:
- Payment clause (`terms.html:112`) has no due dates, payment methods, late-payment rule, GST, or
  monthly-plan term and cancellation.
- Refund clause (`terms.html:117-122`) has no measurable "work begins", no refund timeline or method,
  and no rule for an inactive client.
- Liability clause (`terms.html:136-137`) needs legal review.
- Missing clauses: hosting and domain account ownership, third-party services and costs,
  confidentiality, A&A as Data Processor with a DPA, acceptance and sign-off, client inactivity,
  non-payment of the balance, termination by A&A, force majeure, severability, entire agreement,
  electronic acceptance, taxes.
- USD figures imply about ₹83.3 per US$1, except the Care Plan (₹799 → $10, about ₹79.9). Owner to
  pick one stated rate (§10, Q4).

---

## 7. Security findings in the legacy code

Severity scale (from note 03): **Critical** = anyone can take or destroy data or cost money now.
**High** = easy to exploit with serious effect. **Medium** = real but limited. **Low** = hardening.
The XSS ratings assume today's setup, where there is no login session to steal. The same patterns
would be High in Studio once real sessions exist.

| ID | Finding | Where | Severity |
|---|---|---|---|
| SEC-01 | **No authentication on any server function.** Anyone can GET all leads, invoices and projects (names, phones, emails, addresses, amounts, notes), POST changes and DELETE any record by id. | `find-leads.js:73`, `leads-store.js:25`, `invoices.js:48`, `projects.js:22`, `logo-library.js:21`, `review-templates.js:20`, `competitor-snapshot.js:8`, `generate-site.js:10` (all in `netlify/functions/`) | Critical |
| SEC-02 | **Shared passcode hard-coded in client-side JS, the only gate.** Same value in all 9 tool pages, committed to git (`c215dae`). Anyone can read it in the page source, or skip it by setting `sessionStorage.aa_gate_passed = '1'`. | `competitor-snapshot.html:72`, `internal-dashboard.html:101`, `invoices.html:183`, `leads-tool.html:168`, `logo-generator.html:99`, `projects.html:124`, `qr-tool.html:80`, `review-templates.html:90`, `site-builder.html:183` | Critical (design); High (exposed secret) |
| SEC-03 | **Google Places cost abuse.** Each open `find-leads` call makes 1 Text Search and up to 20 Place Details calls, plus up to 20 website fetches. No auth, rate limit or daily cap. | `netlify/functions/find-leads.js:55-71`, `:84-116` | High |
| SEC-04 | **SSRF.** `competitor-snapshot` fetches any `http(s)` URL, follows redirects, and has no block on `localhost`, private or link-local addresses. Response signals leak facts about the target. | `netlify/functions/competitor-snapshot.js:12-22`, `lib/website-analyzer.js:25-37` | High |
| SEC-05 | **Stored XSS in the logo library.** Any SVG string is stored and later inserted raw with `innerHTML`. | `netlify/functions/logo-library.js:43`, `logo-generator.html:253-255` | High |
| SEC-06 | **No security headers on any page.** No CSP, HSTS (unknown whether Netlify adds it), X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors, COOP or CORP. The contact form can be framed. | `netlify.toml:1-48` | Medium |
| SEC-07 | **Whole folder published.** `publish = "."` probably serves the function source and `netlify.toml` as static files. No secrets are in that source, but it maps every open endpoint. Verify with `curl` on a deploy. | `netlify.toml:2` | Medium |
| SEC-08 | **Third-party scripts with no SRI.** GSAP from cdnjs loads render-blocking in `<head>` on every page, including the form page. qrcodejs 1.0.0 (unmaintained) on the QR tool. Google Fonts everywhere. All send visitor IPs to third parties. | Every public page lines 16-18 and 44-45; `qr-tool.html:10`; generated sites `lib/components.js:248-249`, `:286-287` | Medium |
| SEC-09 | **Stored XSS in review templates.** Custom text goes into an `onclick` attribute through `JSON.stringify` with no HTML escaping. The same line breaks Copy. | `review-templates.html:146`, `netlify/functions/review-templates.js:39` | Medium |
| SEC-10 | **Stored XSS in invoice line items.** Line items are stored as sent and `qty` is printed unescaped. Fake payment details could be injected into a printed invoice. | `netlify/functions/invoices.js:113-117`, `:132`, `invoices.html:449` | Medium |
| SEC-11 | **Stored XSS and mass assignment in projects.** Checklist text goes into `value="…"` with an escaper that does not escape quotes. Updates merge the whole request body into the record. | `projects.html:257`, `netlify/functions/projects.js:48`, `:66` | Medium |
| SEC-12 | **`escapeHtml` is unsafe inside attributes** (escapes `& < >`, not quotes). Used in attributes in several places. | `leads-tool.html:197-201`, `:285`, `:363`, `:394`, `:403`; `projects.html:257`; `site-builder.html:228-229`, `:243-244`, `:255`; `invoices.html:256` | Medium (pattern) |
| SEC-13 | **Script injection in generated sites and the builder preview.** JSON-LD is built with `JSON.stringify`, which does not escape `</script>`. The preview iframe uses `srcdoc` with no `sandbox`. A business name from a Google listing can reach it. | `lib/components.js:244`, `site-builder.html:397` | Medium |
| SEC-14 | **No input validation or size limits on any function.** No schema checks, length limits or type checks. One large write can break a whole store. | `find-leads.js:82-84`, `invoices.js:113-117`, `projects.js:62`, `review-templates.js:31-39`, `logo-library.js:43`, `generate-site.js:25` | Medium |
| SEC-15 | **Unbounded response read in the analyzer.** The timeout ends when headers arrive; the body is read with no time or size cap. Status and content type are ignored. | `lib/website-analyzer.js:10-18`, `:36-37` | Medium |
| SEC-16 | **Race conditions and non-atomic invoice numbers.** Two invoices created at once can get the same number. Whole-array rewrites lose edits. | `netlify/functions/invoices.js:26-32`, `:144-146` | Medium (data integrity) |
| SEC-17 | **Public form has weak handling.** No server-side validation, no rate limit, no CAPTCHA (honeypot only). Success shown on failure. No timeout or double-submit guard. Wrong email in the error alert. | `contact.html:108-114`, `assets/main.js:13-31` | Medium |
| SEC-18 | **Process collects ID documents.** The onboarding checklist tells the owner to collect Aadhaar, PAN and bank details. The tool stores only the checklist text, but the process conflicts with the brief. | `projects.html:194` | Medium (data protection) |
| SEC-19 | **Personal data kept forever, cross-border, no audit trail.** Leads, invoices and projects sit in Netlify Blobs (region unknown) with no retention, no purge and hard deletes with no log. Places data is stored long term, which may conflict with Google's terms (unverified). | Note 03 §5; `leads-store.js:95-98`, `invoices.js:156-159`, `projects.js:79-82` | Medium (compliance) |
| SEC-20 | Lead names from Google can break out of an `onclick`; lead `website` values go into `href` with no scheme check. | `leads-tool.html:285`, `:394`, `:403` | Low-Medium |
| SEC-21 | Error messages return `err.message` and Google's raw error text to the caller; a missing key reveals the env var name. | `find-leads.js:60`, `:77-79`, `:130`, and every other function's catch block | Low |
| SEC-22 | POST handlers parse any `Content-Type`, so another site can send a `text/plain` POST (CSRF-style). | `leads-store.js:67`, `invoices.js:81`, `projects.js:39`, `logo-library.js:32`, `review-templates.js:30` | Low (now) |
| SEC-23 | CSV export does not neutralise cells starting with `=`, `+`, `-`, `@`. | `leads-tool.html:517-535` | Low |
| SEC-24 | `robots.txt` lists every internal tool URL, and its `Disallow` stops crawlers from seeing the `noindex` header. | `robots.txt:3-11` | Low |
| SEC-25 | The analyzer does not read the target's `robots.txt`; the brief requires it. | `lib/website-analyzer.js:36` | Low (compliance) |
| SEC-26 | Legacy Places endpoints put the API key in the URL query string (server side only; not sent to the browser). | `find-leads.js:56`, `:67` | Low |
| SEC-27 | Dependencies use caret ranges, no lockfile, no `npm audit`, no Dependabot or Renovate. | `netlify/functions/package.json` | Low |

Not found: hard-coded API keys (Google `AIza`, `sk_`, `rzp_`, `ghp_`, `xox`, PEM blocks). The Places key
is read from `GOOGLE_PLACES_API_KEY` on the server (`find-leads.js:3`, `:76`). There is no `.env` file,
`node_modules` or lockfile in `legacy/site-v1/`.

What this means before any rebuild:
- Do not deploy the legacy tool pages or functions again. Studio is built and tested locally first
  (`docs/BRIEF.md:12-13`), then deployed behind Supabase Auth (free tier) with a server-side JWT check
  in every function.
- Netlify site password protection would be a stop-gap for the legacy tools: **PAID - needs owner
  approval** (Pro plan, per note 03). The free alternative is to take the tool pages and functions
  offline until Studio replaces them.

---

## 8. What is missing compared with the brief

Status: **Exists** = present and usable as is or with small fixes. **Partial** = present but
incomplete or wrong. **Missing** = not present. **Unknown** = not measured.

### 8.1 Non-negotiable rules (`docs/BRIEF.md:37-49`)

| Requirement | Status | Evidence |
|---|---|---|
| No invented facts | Partial | Invented work, hero client, "Most picked", unsourced numbers (§5.2, §5.3) |
| `TODO(real-content)` on every placeholder | Missing | No `TODO` markers anywhere |
| Secrets only in env vars | Partial | Places key in env (`find-leads.js:76`); shared passcode in code (SEC-02) |
| Committed `.env.example` | Missing | Not in the repo |
| `.gitignore` | Exists | Repo root `.gitignore` ignores `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key` |
| No "DPDP compliant" / "fully secure" claims | Exists | None found |
| Real contact details everywhere | Partial | Correct everywhere except `assets/main.js:29` |

### 8.2 Architecture (`docs/BRIEF.md:51-76`)

| Requirement | Status | Evidence |
|---|---|---|
| Monorepo (`apps/site`, `apps/studio`, `packages/modules`, `packages/ui`, `templates`, `functions`, `docs`) | Missing | Flat static folder |
| Astro + TypeScript public site | Missing | Hand-written HTML |
| Vite + React + TypeScript Studio | Missing | Static HTML tool pages |
| Supabase (Postgres, Auth with MFA, RLS, Storage) | Missing | Netlify Blobs JSON arrays |
| Razorpay hosted checkout or payment links | Missing | Only a UPI QR payload (`qr-tool.html:151-161`) |
| Pinned versions | Missing | Caret ranges; CDN scripts |
| Design tokens: one-line colour change | Partial | 12 CSS variables, 39 more hard-coded colours (note 01 §8) |
| All business data in one file | Partial | `lib/pricing-data.js` (internal, 17 add-ons); public pages hard-code everything |
| `docs/ARCHITECTURE.md` | Missing | Phase 0 deliverable, not yet written |

### 8.3 Public website (`docs/BRIEF.md:79-105`)

| Requirement | Status | Evidence |
|---|---|---|
| `docs/DESIGN.md` art direction | Missing | Phase 0 deliverable |
| Self-hosted, distinctive type pairing | Partial | Fredoka + JetBrains Mono from Google Fonts |
| Hero "we rebuild the websites you outgrew" | Exists | `index.html:6`, `:93-102` |
| Before/after slider: polished, keyboard, touch | Partial | Range input works by keyboard; no `aria-valuetext`; touch drag on the grip only; mock not hidden from screen readers (note 01 §8) |
| Purposeful motion, respects reduced motion | Partial | Reduced-motion CSS leaves infinite animations cycling (`style.css:17-20`); content hidden without JS |
| Core Web Vitals green | Unknown | Not measured; LCP hidden behind the fade-in |
| Home | Exists | `index.html` |
| Services / Features | Exists | `features.html` |
| Pricing: 3 packages | Exists | `pricing.html:113-160` |
| Pricing: comparison table | Exists | `pricing.html:170-181` (and a different one in `features.html:171-197`) |
| Pricing: add-ons | Exists | `pricing.html:189-238` |
| Pricing: INR/USD toggle | Partial | Pricing page only, USD typed by hand, not remembered, no `aria-pressed` (`assets/main.js:151-163`) |
| Pricing: animated comparison | Missing | Static table |
| "Build your quote" estimator (outputs a request) | Missing | none |
| Work with an honest empty state | Missing | Page exists but shows invented projects |
| FAQ | Exists | `faq.html` |
| Contact | Partial | Form cannot reply (§5, I6) |
| About | Missing | none |
| Terms | Partial | `terms.html`, template text and gaps (§6) |
| Privacy Notice | Partial | `privacy.html`, named "Privacy Policy", gaps (note 02 §6.2) |
| Cookie Policy | Missing | none |
| Grievance Redressal | Missing | none |
| Free website audit request flow | Partial | One 2-field form on `contact.html`; no separate flow, no reply channel |
| Custom 404 page (not in the brief, but expected) | Missing | none |
| Mobile first, 360 / 768 / 1280, no horizontal scroll | Unknown | Not rendered. CSS suggests clipping at 360 px (`contact.html:125`, `style.css:287`, `:293`). |
| 44 px tap targets | Partial | Nav CTA about 41 px, hamburger 40 px, currency buttons about 32-34 px, footer links about 18-20 px |
| WCAG 2.2 AA contrast | Partial | Several fails, e.g. amber focus ring 1.65:1 (`style.css:46`), form placeholder 4.08:1, WhatsApp icon 1.98:1 |
| Visible focus, full keyboard use | Partial | Collapsed mobile menu links stay focusable (`style.css:317-323`); nav toggle and FAQ lack `aria-expanded` |
| Screen-reader labels | Partial | Form inputs have no labels (`contact.html:111-112`); no `<main>` or skip link |
| Content ready for Hindi and Marathi | Missing | English hard-coded in HTML; `lang="en"`; no `hreflang` |
| Unique titles and meta | Exists | All unique (note 01 §6); home description too long |
| Open Graph | Partial | No `og:site_name`, `og:locale`, image alt or size; image 1200 × 400 |
| Organization / LocalBusiness JSON-LD | Partial | Present on every page; address, `areaServed` and `priceRange` unverified or wrong |
| FAQ JSON-LD | Missing | none |
| `sitemap.xml`, `robots.txt` | Partial | Both exist; robots lists internal URLs; no `lastmod` |
| Clean URLs | Missing | All `.html` |
| Descriptive alt text | Exists (n/a) | No `<img>` tags on public pages |
| Floating WhatsApp button (`wa.me/918454021541`, prefilled) | Exists | `index.html:309-311`; icon contrast fails (1.98:1) |
| Forms post to a server-side function | Missing | Netlify Forms directly (`contact.html:108`) |
| Fields: name, phone or email, business name, website/Instagram, message | Partial | Business name and website only |

### 8.4 Security (`docs/BRIEF.md:107-141`)

| Requirement | Status | Evidence |
|---|---|---|
| HTTPS only and HSTS | Unknown | Netlify provides TLS; nothing in config; HSTS default unverified |
| Strict CSP | Missing | SEC-06 |
| X-Content-Type-Options, Referrer-Policy, Permissions-Policy | Missing | SEC-06 |
| `frame-ancestors 'none'` | Missing | SEC-06 |
| COOP / CORP | Missing | SEC-06 |
| Self-hosted fonts, scripts and images | Missing | SEC-08 |
| SRI for any unavoidable external script | Missing | SEC-08 |
| Server-side schema validation, length limits, type checks | Missing | SEC-14, SEC-17 |
| Escape all output | Partial | Generator `esc()` is good (`lib/components.js:6-13`); tools use an attribute-unsafe escaper (SEC-12) |
| Parameterised queries | n/a | No database |
| Honeypot | Exists | `contact.html:110` |
| Rate limiting per IP | Missing | none |
| Privacy-friendly CAPTCHA with fallback | Missing | none |
| Least-privilege server keys; service-role key never in browser | n/a | No Supabase yet |
| Pinned deps, clean `npm audit`, Dependabot or Renovate | Missing | SEC-27 |
| RLS on every table, default deny, cross-user tests | Missing | No database |
| Field-level encryption for sensitive fields | Missing | none |
| No Aadhaar, PAN, bank or card numbers | Partial | Not stored, but the checklist tells the owner to collect them (SEC-18) |
| Append-only audit log | Missing | Hard deletes, no log (SEC-19) |
| Backups with a tested restore | Missing | none for A&A's own data |
| Supabase Auth, mandatory TOTP MFA, short sessions, roles | Missing | Shared passcode only |
| No shared passcodes, no client-only gating, server-side auth on every route | Missing (fails) | SEC-01, SEC-02 |
| `docs/INCIDENT-RESPONSE.md` with templates | Missing | none |
| Logs without personal data in plain text | Partial | One log line, no personal data (`find-leads.js:125`) |
| Error monitoring without personal data | Missing | none |

### 8.5 DPDP controls (`docs/BRIEF.md:143-174`)

The current DPDP Rules and commencement dates were not checked for this audit. That research
belongs in `docs/COMPLIANCE.md`, with citations (`docs/BRIEF.md:145-147`).

| Requirement | Status | Evidence |
|---|---|---|
| Plain-language notice at every point of collection | Missing | No notice link near the form (`contact.html:108-114`) |
| Separate, unticked, specific consent checkbox per form | Missing | none |
| Withdrawal as easy as giving consent | Missing | none |
| Consent record per submission (timestamp, notice version, purpose, channel, hashed id) | Missing | none |
| Marketing consent never bundled | Partial | Promised (`privacy.html:109`); no mechanism |
| `docs/DATA-MAP.md` | Missing | Phase 0 deliverable |
| Configurable retention and automatic purge | Missing | "reasonable period" (`privacy.html:124`); data kept forever |
| Data-subject request workflow (access, correction, erasure, withdrawal, nomination) with due dates and log | Missing | Email only (`privacy.html:121`) |
| Grievance Officer page with timelines | Missing | none |
| Children: age-gate wording and minor-data handling | Partial | Under-18 statement only (`privacy.html:127`) |
| DPA template, client DPDP handover pack, pre-launch checklist (A&A as processor) | Missing | Generated sites collect visitor data with no notice or consent (`lib/components.js:191-206`) |
| No non-essential cookies by default | Exists (unverified on live) | No cookies set by legacy code; tools use sessionStorage and localStorage only |
| Privacy-first, cookieless analytics or real consent banner | n/a | No analytics installed; the notice mentions one anyway (`privacy.html:118`) |
| Record storage location; prefer India; document transfers | Missing | Netlify Forms and Blobs, region unknown; Google Fonts and cdnjs undisclosed |
| `docs/COMPLIANCE.md` control map and "needs legal review" list | Missing | Later phase |

### 8.6 Studio (`docs/BRIEF.md:177-210`)

| Studio feature | Status | Evidence |
|---|---|---|
| Auth, light VS Code-style theme, file-tab navigation | Missing | Passcode gate, sidebar shell (`assets/admin-shell.js`) |
| 1. Leads: Places finder, multi-category, location, 0-100 score, no-website flag, suggested platforms, save, status pipeline | Partial (exists in legacy) | `leads-tool.html`, `find-leads.js`, `lib/website-analyzer.js` |
| 1. Leads: notes, follow-up reminders | Missing | No such fields (note 03 §7) |
| 1. Leads: respect robots.txt, business data only | Missing | SEC-25; sole traders' names and phones stored |
| 2. CRM pipeline Lead → … → Fully paid / Lost | Partial | Stages match exactly (`projects.js:10`); no Client entity; leads use a separate status list (`leads-store.js:23`) |
| 2. Activity timeline per client | Missing | none |
| 3. Quotes and invoices, INR first | Partial | `invoices.html`, `invoices.js` |
| 3. GST-ready fields (GSTIN, HSN/SAC, tax toggles) | Missing | One tax % field (`invoices.html:139`) |
| 3. 50/50 deposit flow | Partial | Halves unit prices in the browser; deposit and final not linked (`invoices.html:275-278`) |
| 3. PDF export | Partial | `window.print()` (`invoices.html:178`) |
| 3. Numbering AA-Q-0001 / AA-INV-0001 | Partial | One `AA-INV-` series for everything, not atomic (`invoices.js:26-32`) |
| 3. Payment status | Partial | Statuses exist; `amountPaid` has no UI (`invoices.js:96-98`) |
| 4. Projects: tasks, milestones, files, approvals | Partial | Checklists only (`projects.html:192-232`) |
| 4. Read-only client view by magic link | Missing | none |
| 4. Per-project handover checklist | Missing | No Website checklist template |
| 5. Config-driven site generator | Partial | Spec to zip (`generate-site.js`, `lib/build-engine.js`); 3 verticals of 6; string templates, not modules; output not a clean repo |
| 6. Compliance centre (consent records, DSRs, retention jobs, DPA and handover generator, breach log) | Missing | none |
| 7. SEO / website audit | Partial | Competitor Snapshot scores one URL |
| 7. QR generator | Exists | `qr-tool.html` (swap the library) |
| 7. Logo and brand kit starter | Partial | Logos only, no brand kit |
| 7. Review-request templates | Missing | Only review-response templates (`review-templates.html:107-114`) |
| 7. WhatsApp message templates | Missing | Only the WhatsApp QR payload |
| 7. Competitor snapshot | Partial | Single-site score, no comparison |
| 8. Settings: roles, MFA, audit log viewer, backups status | Missing | none |

### 8.7 Module library (`docs/BRIEF.md:203-210`)

| Module | Status | Evidence |
|---|---|---|
| contact-and-lead-form with consent capture | Partial | Generator contact form, Netlify Forms, no notice or consent (`lib/components.js:191-206`) |
| booking / appointments | Missing | CTA hooks only (`lib/build-engine.js:131-133`) |
| online payments via Razorpay | Missing | none |
| catalog / menu | Missing | Services list only (`lib/components.js:147`) |
| WhatsApp click-to-chat and catalog | Partial | Button only (`lib/components.js:212-215`) |
| reviews display | Partial | Testimonials, omitted when empty (`lib/components.js:177-188`) |
| gallery | Partial | Text-label tiles, no images (`lib/components.js:163-175`) |
| multi-language | Missing | none |
| cookie / consent manager | Missing | none |
| SEO and schema helpers | Partial | JSON-LD (escaping bug, SEC-13), sitemap and robots (`lib/build-engine.js:146-153`; relative `Sitemap:` line) |
| analytics (privacy-first) | Missing | none |
| auth for client portals | Missing | none |
| file upload with virus-scan hook and limits | Missing | none |
| admin dashboard kit | Missing | `internal-dashboard.html` is a counts page |
| email / notification sender | Missing | none |
| Per-module README, config schema, tests, security notes, DPDP note | Missing | none |
| Docs for adding a module and a vertical template | Missing | none |

### 8.8 Process and acceptance (`docs/BRIEF.md:213-234`)

| Requirement | Status | Evidence |
|---|---|---|
| Tests, including RLS cross-user tests | Missing | No tests in the legacy code |
| Headless browser screenshots at 360 and 1280 | Missing | **Playwright is not installed** on this machine (note 01, method), although the brief says it is (`docs/BRIEF.md:224`) |
| Security headers checked on a deploy preview | Missing | No preview yet |
| Forms end to end (consent record, spam blocked, erasure) | Missing | No consent or erasure exists |
| Accessibility and Lighthouse checks | Missing | Not run |
| `README.md` for editing colours, copy, prices, modules and templates | Missing | none |

---

## 9. Content to carry forward (KEEP list)

Merged from note 01 §10, note 02 §9 and note 03 §6 and §8. "Verbatim" = carry the text as is.
"Near-verbatim" = keep it with the fix noted. All prices stay as they are until the owner decides §6.

### Positioning and page copy
1. Core idea and title: "We rebuild the websites you outgrew" (`index.html:6`).
2. Hero headline: "Your website is still stuck in 2014. Let's fix that." (`index.html:96`).
3. The before/after slider **concept** (`index.html:104-143`), rebuilt as a labelled illustration
   with an Indian example business, Pointer Events, `aria-valuetext`, a 44 px handle, and the mock
   hidden from assistive tech.
4. The six "signs your site is holding you back" (`index.html:163-170`), without unsourced numbers.
5. The four-step process: Free audit → Fixed quote → Build & review → Launch & support
   (`index.html:234-239`).
6. CTA hook: "Send us your website (or your competitor's)." (`index.html:263`).
7. "Let's fix your website" and "Free, no-obligation audit" (`contact.html:96`, `:105`).
8. Trust strip: "Fixed price before we start — ever" (verbatim, `index.html:149`); code ownership
   (near-verbatim, add "once paid in full", `index.html:151`); "Mobile-first, on every single
   build" (`index.html:152`).
9. Feature taxonomy: Design & experience / Performance & technical foundation / Growth & visibility
   (`features.html:105`, `:113`, `:121`).
10. "Not just websites" and "Beyond the launch" service lines (`features.html:133-169`). The
    Zomato/Swiggy document handling needs an owner decision first.
11. "Want your business featured here next?" (`work.html:117`) as the seed for the empty Work page.

### Pricing data
12. Verbatim: package names, taglines, INR prices, price notes and all 18 card bullets
    (`pricing.html:115-156`).
13. Verbatim: comparison rows for pages, revisions, delivery, support and ownership
    (`pricing.html:174-179`). Merge in the extra Features rows (`features.html:182-188`) after I2,
    I3 and I8 are decided.
14. Verbatim: every add-on name, price and description (`pricing.html:194-235`, `:201`), with one
    name per item (I25) and one WhatsApp description (I27).
15. Verbatim: restaurant onboarding condition (`pricing.html:219`).
16. Verbatim: "USD figures are an approximate reference conversion, not a live exchange rate. Final
    invoices are issued in INR unless agreed otherwise." (`pricing.html:102`) and the footer line
    "Prices shown in INR. Approx. USD conversions for reference only." (`pricing.html:296`).
17. Near-verbatim: USD values, generated from one stated rate in the data file.
18. Verbatim: guarantee cards "Price agreed before we start" and "You own everything, on
    completion" (`pricing.html:248-249`). Near-verbatim: "Revisions until it's right"
    (`pricing.html:250`) with a new heading (I14).
19. Add to the data file: Extra Revision Round ₹1,499 (`pricing-data.js:17`), if the owner publishes
    it (I1).

### FAQ
20. Near-verbatim: all 7 answers (`faq.html:105-130`) with the fixes in note 02 §5. F4
    (`faq.html:117-118`) only after the statistic is sourced or dropped.

### Terms
21. Verbatim: §1 acceptance (`terms.html:106`), §2 scope and quotes (`:109`), the revision-round
    definition (`:115`), the three-stage refund structure (`:119-121`), the timeline caveat
    (`:125`), ownership on full payment plus third-party licences (`:128`), support window scope
    (`:134`), the no-guaranteed-outcomes sentence (`:137`), client content responsibility (`:140`),
    the version-in-force rule (`:146`).
22. Near-verbatim: payment (`:112`) plus GST, due dates and methods; not-included list (`:131`)
    with the "all available as add-ons" claim fixed; governing law (`:143`) with a named city.

### Privacy (only while still true after the rebuild)
23. "We do not collect this information through any hidden tracking or third-party data broker."
    (`privacy.html:106`); the purposes list (`:109`); "We do not use your information for unrelated
    marketing without your separate consent." (`:109`); the rights list with the invoice-retention
    exception (`:121`); the children statement (`:127`). Rewrite everything else.

### Contact and conversion
24. Correct email and phone (everywhere except `assets/main.js:29`).
25. The WhatsApp button with its prefilled audit message (`index.html:309`).
26. The honeypot (`contact.html:110`), as one layer behind a server-side function.

### Brand and SEO
27. Palette: ink `#14161f`, paper `#f5f6f3`, cobalt `#2f5fff`, amber `#ffb338`, slate `#5b616e`.
    Amber only for accents and on dark backgrounds, never for focus rings or text on light.
28. Logo mark concept: two squares and an up-right arrow ("upgrade"). Outline the wordmark, drop
    the Comic Sans fallback, redo the OG image with this mark.
29. JetBrains Mono eyebrow and label style; dark price cards with a cobalt featured card.
30. Motion ideas in a lighter form: hero entrance, scroll reveal, card hover lift, logo hover.
    Behind `prefers-reduced-motion`, and never hiding content without JS.
31. SEO patterns: unique titles and descriptions, canonicals, OG tags, LocalBusiness JSON-LD with the
    correct phone and email, a sitemap of public pages, `noindex` on internal pages. Generate them
    from one config. Add FAQPage JSON-LD and a 1200 × 630 OG image.

### Studio logic to port (with the fixes in note 03)
32. "Outdated website" score and its signals (`lib/website-analyzer.js:20-62`), with SSRF guard,
    caps, redirect and status handling, robots.txt check and tests. Use one set of score bands.
33. No-website detection and merge by `place_id` (`find-leads.js:20-35`, `:100`).
34. Suggested platforms per category (`find-leads.js:37-53`), with whole-word matching.
35. The 9-stage pipeline (`projects.js:10`), project types (`projects.html:89-95`) and the
    Platform Onboarding, Ads Setup and Growth Retainer checklists (`projects.html:192-232`), with
    the KYC step reworded.
36. Invoice document types, statuses, totals maths (discount before tax) and INR formatting
    (`invoices.js:13`, `:34-46`, `:123`; `invoices.html:206-208`). Store the full quote and derive
    deposit and balance.
37. Site spec shape and the "omit empty sections" rule (`site-builder.html:339-359`,
    `lib/build-engine.js:24-36`, `lib/components.js:166`, `:180`); vertical copy for 3 verticals
    (`lib/site-templates.js:7-64`) without the unchecked trust points.
38. Theme maths: fixed neutrals, validated primary and accent, dim and dark mixes (`lib/theme.js:28-51`).
39. Logo engine (`assets/logo-gen-engine.js`): 6 styles, escaped text, hex validation.
40. QR payload builders for WhatsApp, UPI and vCard (`qr-tool.html:140-174`), with UPI amount checks
    and vCard escaping.
41. The 6 review-response texts (`review-templates.html:107-114`).

---

## 10. Questions for the owner

Only questions that block a later phase. The phase each one blocks is in brackets.

1. **Is the legacy site with the internal tools live at https://aacreations.netlify.app?** If yes,
   the open functions (SEC-01) are a live exposure. Do you want the tool pages and functions taken
   offline now, and do you know what the Blobs stores and Netlify Forms hold (real people's data)?
   [Now; Phase 2 deploy]
2. **Have you used the legacy tool passcode anywhere else** (Gmail, Netlify, Google Cloud, other
   accounts)? If so, change it there. [Now]
3. **Domain.** Do you control the `aacreations.netlify.app` subdomain? Will the site launch on it,
   or on a custom domain? A custom domain costs money to register: **PAID - needs owner approval**;
   the free alternative is the netlify.app subdomain. [Phase 1 config, Phase 2 SEO]
4. **USD rate.** Which single INR-per-USD rate should generate all USD figures? Today they imply about
   ₹83.3, and the Care Plan implies ₹79.9. [Phase 2 pricing]
5. **Pricing conflicts in §6.** Please decide each one. The ones that block the pricing data file:
   - a. AI/GEO visibility: standard on every build, or a ₹3,999 add-on for Starter and Growth? (I2)
   - b. Custom: are online payments and booking included, or add-ons? Page count "12+" or a
     starting number? (I3, I4)
   - c. What SEO does Starter include, and what does the ₹2,999 Basic SEO add-on add for Growth?
     (I8, I9)
   - d. WhatsApp click-to-chat standard, with the ₹1,999 add-on covering the Business profile and
     catalog? (I10)
   - e. Google Business Profile: which packages include it? (I11)
   - f. Publish the Extra Revision Round at ₹1,499, or change the Terms? (I1)
   - g. Social Media Activation: ₹2,000 or ₹1,999? (I21)
   - h. Is "logo design" (₹3,999) the same product as "Logo & Brand Kit" (₹3,999)?
   - i. Is there a per-request rate after the support window, a social-posting retainer price, or
     more than one Care Plan tier? (I22)
   - j. "Most picked": remove, or use "Recommended"? (I32)
   - k. Where is the "pricing workbook" (`pricing-data.js:3`), and does it differ from these
     prices? [Phase 2 pricing, Phase 3 invoices]
6. **Legal identity.** Registered business name, entity type (sole proprietorship, LLP or other),
   registered address (and whether any address may be published), city for the jurisdiction clause,
   GST registration and GSTIN, Udyam number if any. [Phase 2 Terms, Privacy Notice, JSON-LD; Phase 3
   invoices]
7. **Grievance Officer.** Name or role, contact email and phone, and the response time you can
   commit to. [Phase 2 Grievance Redressal page]
8. **Area served and location.** Mumbai only, all of India, or international on request? Is Mumbai
   your actual base? [Phase 2 copy and JSON-LD]
9. **Service promises.** Confirm or change: reply within 24 hours, Mon–Sat 10am–7pm IST, delivery
   5–7 days / 10–14 days / 3–4 weeks, "Launch in 5–14 days", the audit video, and client comments on
   preview links. [Phase 2 copy]
10. **Statistics.** Do you have sources for "over 60% of local searches", "8+ seconds / 3 seconds",
    "under 2.5 seconds" and "₹80,000–₹3,00,000"? Without sources they are removed. [Phase 2 copy]
11. **ID documents.** The onboarding checklist and the Zomato/Swiggy service involve Aadhaar, PAN
    and bank details (`projects.html:194`, `features.html:143`). The brief says not to collect them.
    Should the service be kept with the client uploading documents directly to the platforms (A&A
    never holds them), reworked, or dropped? [Phase 2 copy, Phase 3 Studio]
12. **Real work.** Is there any real project (paid or not) you have permission to show? If not, the
    Work page launches as an honest empty state. [Phase 2 Work page]
13. **Newer copy.** The 2026-11-18 copy is described as identical apart from the Work page and the
    domain. Is there any edit in it that should win over the Desktop copy? [Phase 2 content]
14. **Playwright.** It is not installed, but the brief's verification steps need it. May I add it as
    a pinned dev dependency (free) and download its browser into the user cache? [Phase 1 CI and
    every phase's verification]
