# Data map (DRAFT v0.1)

**Draft for owner confirmation. Engineering document, not legal advice.**

| Item | Value |
|---|---|
| Version | 0.1 (draft) |
| Date | 2026-11-22 |
| Status | Waiting for owner review. Retention periods are proposals, not decisions. |
| Owner sign-off | Pending |
| Required by | `docs/BRIEF.md:155-160` (data map, retention defaults, purge job) |
| Feeds | Privacy Notice, consent text, `docs/COMPLIANCE.md`, the client DPDP handover pack, purge jobs, RLS design |

Sources read for this draft: `docs/BRIEF.md` (sections 2-5), `docs/audit/notes/01-public-pages.md`,
`docs/audit/notes/02-pricing-legal.md`, `docs/audit/notes/03-internal-tools.md`,
`docs/research/DPDP-RULES.md`, and the legacy files cited inline.
`docs/research/FREE-TIER-AND-STACK.md` did not exist when this draft was written. Every provider
region, limit or feature marked **(unverified)** below must be checked against it, or at project
creation, before Phase 2.

> **Secret found in the legacy code (repeat of note 03).** A shared plain-text passcode sits in all 9
> internal tool pages: one `const PASSCODE` line each, in `legacy/site-v1/` at
> `competitor-snapshot.html:72`, `internal-dashboard.html:101`, `invoices.html:183`,
> `leads-tool.html:168`, `logo-generator.html:99`, `projects.html:124`, `qr-tool.html:80`,
> `review-templates.html:90` and `site-builder.html:183` (count re-checked today). It is
> in git history (commit `c215dae`). The value is not repeated here. Treat it as public and never reuse
> it. The legacy functions behind those pages have no server-side auth at all
> (`docs/audit/notes/03-internal-tools.md` §4 #1), so any personal data in the legacy Netlify Blobs
> stores may be readable by anyone if that version is live (open question O-2).

---

## 1. Scope, roles and conventions

### 1.1 Legal status in one paragraph

Most DPDP duties start on **13 May 2027** (`docs/research/DPDP-RULES.md`, "Status today"). Until then,
the IT Act s.43A with the SPDI Rules 2011 and the CERT-In Directions of 28 April 2022 apply. This map is
designed to the DPDP Act and Rules now, so nothing has to be rebuilt in May 2027. Where a number comes
from a rule that is not yet in force, the table says so.

### 1.2 Roles

| Role | When A&A has it | Examples | What this map does |
|---|---|---|---|
| **A&A as Data Fiduciary** | A&A decides why and how the data is used (Act s.2(i); `DPDP-RULES.md` §B intro) | Own site forms, WhatsApp/email enquiries, Studio CRM (leads, clients, contacts, quotes, invoices, projects), Studio users, consent, rights-request, audit and breach records | Sections 3a-3k and 3m. A&A owns notice, consent, retention, rights and breach duties. |
| **A&A as Data Processor** | A&A processes data for a client who is the Fiduciary (Act s.2(k)) | Client sites and tools built from `/packages/modules` where A&A hosts, operates or can access the data (forms backend, bookings, portal, payments) | Section 3l. The client owns the duties. A&A acts only on the client's written instructions under a DPA (`DPDP-RULES.md` §B11) and supplies the handover pack (`docs/BRIEF.md:164-168`). |
| **Possibly neither** | A&A builds a site, hands it over, and has no access to its data afterwards | Static site deployed to the client's own Netlify account | Lawyer to confirm (`DPDP-RULES.md` §C6). The map still lists the fields, because the handover pack needs them. |
| **Mixed** | One input holds both kinds of data | Site generator inputs: the client's own contact details (A&A as Fiduciary) and the client's customers' names in testimonials (A&A as Processor) | Marked per field in 3l. |

People whose data appears in this map (Data Principals): site visitors, enquirers, people making rights
requests and their nominees, leads (business owners found through Google Places), client contacts, Studio
users (Amey and collaborators), and, on the processor side, the client's own customers and staff.

### 1.3 Scope markers

| Marker | Meaning |
|---|---|
| **Launch** | Phase 2: public site deployed on Netlify. Studio is not deployed (`docs/BRIEF.md:12-13`). |
| **Later-P1** | Phase 1 foundation (schema, auth with MFA), used with synthetic data only. |
| **Later-P3** | Phase 3 Studio core (leads, CRM, quotes, invoices, projects, portal). |
| **Later-P4** | Phase 4 module library and site generator. |
| **Later-P5** | Phase 5 compliance centre (consent, rights requests, retention jobs, DPA, breach log). |

### 1.4 Codes used in the tables

**Lawful basis**

| Code | Meaning |
|---|---|
| `C-svc` | Consent under Act s.6, for the service purpose (reply to the enquiry, prepare the audit or quote). |
| `C-mkt` | Separate consent under s.6 for marketing. Never bundled with `C-svc` (`docs/BRIEF.md:153-154`). |
| `LU-7a` | Legitimate use under s.7(a): the person gave the data voluntarily for a specified purpose and has not objected. Whether A&A may rely on it for enquiries is open (`DPDP-RULES.md` §C4). |
| `LU-7i` | Legitimate use under s.7(i): employment-related processing. Only if a collaborator is an employee. |
| `LAW` | Kept because another law requires it. DPDP s.8(7) allows keeping data that a law requires. The other law is named in the row. |
| `SEC` | Security records required by s.8(5) and Rule 6(1)(c), (e). How this maps to a s.4 basis is a lawyer question (L-6). |
| `NPD` | Not personal data (for example a company's business facts, or a random id with no link to a person). |

**Who can see** (roles from `docs/BRIEF.md:132-135`)

| Code | Who |
|---|---|
| `O` | Owner (Amey) |
| `CO` | Collaborator (only records assigned to them, unless stated) |
| `RO` | Read-only user (masked contact fields unless stated) |
| `CLP` | Client contact through the portal link (own project only, read-only) |
| `FN` | Server function or job (service key, never in the browser) |
| `VEN` | Vendor staff, under that vendor's terms (for example Netlify or Supabase support) |

**Where stored**: system ids from section 2 (`N3`, `SB1`, `GM` and so on).

**Retention**: codes `RT-*` from section 4.

### 1.5 Design rules that apply to every table

1. **Collect only the listed fields.** Public forms collect only name, phone or email, business name,
   website/Instagram URL and message (`docs/BRIEF.md:103-105`), plus the checkboxes section 4 of the brief
   requires.
2. **No personal data in URLs, logs, git, error messages or test fixtures.** Test data uses
   `example.com` addresses and phone numbers that are clearly invalid. Do not reuse the legacy sample
   number `+91 98765 43210` (`legacy/site-v1/invoices.html:122`, `legacy/site-v1/site-builder.html:129-130`):
   it has a valid mobile format and may belong to a real person.
3. **Keyed hashes, not plain values, for lookups and logs.** HMAC-SHA256 with secrets held only in
   environment variables:
   - `CONSENT_HASH_KEY`: stable. Used for consent records, rights requests and the do-not-contact list.
     Rotating it breaks lookups, so it needs a versioned scheme.
   - `RATE_LIMIT_SALT`: rotates every 24 hours, so rate-limit keys cannot be linked across days.
   - `LOG_HASH_KEY`: stable. Used for IP hashes in security events.
   A keyed hash is pseudonymous data. It is still personal data, because A&A holds the key.
4. **Normalise before hashing.** Email: trimmed, lower-case. Phone: E.164 (`+91` plus 10 digits).
5. **Every person-linked record carries** `lawful_basis`, `purpose`, `notice_version` (where a notice was
   shown) and `last_inbound_at`. The retention clock runs from the person's last contact with A&A, not
   from A&A's last contact with them (Act s.8(11); `DPDP-RULES.md` §B6).
6. **Free-text fields** (message, notes) have length caps, a prohibited-data scan on the server
   (section 5), and are never logged.
7. **Masking.** Lists show masked phone and email (for example first 2 and last 2 characters). Showing the
   full value is a "reveal" action that writes an audit event (Later-P3).
8. **Encryption.** Managed encryption at rest and TLS in transit everywhere. Field-level encryption
   (method decided in `docs/ARCHITECTURE.md`) for: GSTIN, billing address, nominee details. Passwords and
   TOTP secrets are held by Supabase Auth, never by A&A code.
9. **Two retention clocks** per record (`DPDP-RULES.md` §B6): the purpose clock, and the one-year floor in
   Rule 8(3) (from 13 May 2027). If the purpose ends first, the record moves to a restricted hold
   (encrypted, owner-only, access-logged, no normal use) until the floor passes. A lawyer must confirm
   this approach (`DPDP-RULES.md` §C5).

---

## 2. Systems and locations

Scope: Launch and Later, per row. "Cross-border" means personal data is stored or processed outside India.

| ID | System | Provider (company country) | Region / country of the data | What it stores or sees (personal data) | Scope | Cross-border |
|---|---|---|---|---|---|---|
| `N1` | Netlify static hosting and CDN | Netlify, Inc. (US) | Global edge network; origin region not published (unverified) | Request logs kept by Netlify: visitor IP, user agent, URL, time. A&A cannot read raw CDN logs on the free plan (unverified). | Launch | **YES** |
| `N2` | Netlify Functions | Netlify (runs on AWS) | AWS us-east-2, Ohio, US, by default (unverified). Choosing another region may be a paid feature (unverified): **PAID - needs owner approval**; free alternative is to accept the default and disclose it. | Form payloads in memory while processing. Function logs (our redacted output only, section 3j), kept by Netlify for a short time (unverified). | Launch | **YES** |
| `N3` | Netlify Forms | Netlify | Not published; treat as US (unverified) | Enquiry and audit submissions (3a, 3b); rights-request submissions at launch (3d). Optional email notification to `GM`. Netlify may record IP, user agent and referrer with each submission (unverified). Posting from our function means it would record the function's values, not the visitor's (verify in Phase 2). | Launch | **YES** |
| `N3a` | Akismet (spam filter used by Netlify Forms) | Automattic, Inc. (US) | US (unverified) | Submission content sent for spam scoring, per Netlify's docs as reported in `docs/audit/notes/01-public-pages.md` §4 (not re-checked today). Whether it can be switched off is unknown. | Launch (if still used) | **YES** |
| `N4` | Netlify Blobs | Netlify | Not published (unverified) | Consent records and withdrawal events (launch only, 3c). Rate-limit counters keyed by hashed IP, 24 hours (3a). | Launch | **YES** |
| `SB1` | Supabase Postgres (Studio database) | Supabase, Inc. (US) | ap-south-1 Mumbai, India, if chosen at project creation (to confirm in `FREE-TIER-AND-STACK.md`) | All Studio data: leads, clients, contacts, quotes, invoices, payment ids, projects, consent records, rights requests, audit log, security events, breach log. | Later-P1 (synthetic data), Later-P3 (real data only after O-1) | Storage in India if Mumbai is chosen. Vendor support access from abroad possible (unverified): **PARTIAL** |
| `SB2` | Supabase Auth | Supabase | Same project (unverified whether every auth component runs in-region) | Studio users: email, password hash, TOTP factors, sessions (Supabase records IP and user agent per session, unverified), auth event log. | Later-P1 | **PARTIAL** |
| `SB3` | Supabase Storage | Supabase | Same project region (to confirm) | Project files, quote and invoice PDFs, signed DPAs. Private buckets only. | Later-P3 | **PARTIAL** |
| `SB4` | Supabase platform logs | Supabase | Unverified | API, database and auth logs. May include request paths and IPs. Free-plan retention is short (unverified). | Later-P1 | **PARTIAL** |
| `GP` | Google Places API | Google LLC (US) | US / global | Sends: search text, location, API key (in a header with the new API; `docs/audit/notes/03-internal-tools.md` §3). Receives: business listings, which can include a sole proprietor's name, mobile number and home address. Google keeps its own request logs. | Later-P3 | **YES** |
| `OSM` | OpenStreetMap Nominatim (place search) and an Overpass API server (Studio "Find leads", default source) | OpenStreetMap Foundation (UK) for Nominatim; Overpass instances are run by volunteers (the default `overpass-api.de` is in Germany, unverified) | UK / EU | Sends: the area text or a map point, the category, our User-Agent `AAStudio/1.0 (local lead finder)` and the laptop's IP. Receives: map data for businesses (name, address, phone, website as mapped by volunteers; ODbL licence). No account, no key. | Later-P3 (local Studio) | **YES** (search text and IP only) |
| `CT` | Cloudflare Turnstile | Cloudflare, Inc. (US) | Global network | Sees the visitor's IP and browser and device signals while the widget runs. Issues a token our function verifies once. We store nothing from it. | Launch | **YES** |
| `RZ` | Razorpay (hosted checkout or payment links) | Razorpay Software Pvt. Ltd. (India) | India (RBI payment-data storage rules, as understood; unverified for A&A's account) | Payer name, email, phone and payment instrument details, held by Razorpay. A&A stores only Razorpay ids, status and amount (3g5). | Later-P3 | No (to confirm) |
| `GH` | GitHub | GitHub, Inc. (US) | US | Code, docs and synthetic test data only. **No personal data allowed.** No remote is configured today (`docs/audit/notes/03-internal-tools.md` §3). | Launch (when a remote is added) | YES, so it must hold none |
| `LP` | Owner's laptop (Windows 11 Home) | Owner | India | Studio development, CSV exports, quote and invoice PDFs, encrypted backups, downloaded client files, and the local rights-request and breach registers used until Later-P5. Must never be committed to git. Do not use the owner's separate PostgreSQL 17 instance on port 5433 for anything here. | Launch and later | No, unless a folder syncs to a cloud drive (then **YES**) |
| `TS` | Tailscale (private network for Studio remote access, optional) | Tailscale Inc. (Canada/US) | Coordination servers in the US/Canada (unverified); relays worldwide | Device names, Tailscale IP addresses, the owner's login email and connection metadata. Studio pages and data travel end-to-end encrypted between the owner's own devices (WireGuard); Tailscale cannot read them, and relays pass only encrypted packets. Studio data stays on `LP`. | Later-P3 (local Studio) | **YES** (device and login metadata only) |
| `GM` | Owner's Gmail (aacreations114119201@gmail.com) | Google LLC (US) | Global | Direct emails, Netlify Forms notifications (with full submission content if enabled), quotes and invoices sent as PDFs, client correspondence. A consumer Gmail account has no processor contract (DPA) (unverified). Google Workspace offers one: **PAID - needs owner approval**. Free alternative: keep as little as possible in Gmail (O-4). | Launch | **YES** |
| `WA` | WhatsApp on the owner's phone (+91 8454 021 541) | WhatsApp LLC / Meta (US, Ireland) | Device in India plus Meta servers; chat backups to Google Drive if enabled | Chats, phone numbers, profile names and photos, media, call logs (3k). | Launch | **YES** |
| `PH` | Owner's phone: calls, SMS, saved contacts | Owner; contact sync by Google or Apple if on | Device; cloud if contact sync is on | Call logs, SMS, saved contacts. When Studio is opened on the phone through `TS`: pages are shown but not stored (API answers are `no-store`, no offline copy); files the owner chooses to download (PDFs, CSVs) are stored on the phone. | Launch | YES if contacts sync |
| `CL` | Client-owned accounts (Netlify, Supabase, Razorpay, Google) | The client | Client's choice; A&A recommends India regions | The client's customers' data from processor-side modules (3l). | Later-P4 | Depends on the client's choices |
| `LEG` | Legacy site at https://aacreations.netlify.app, if live | Netlify | Unknown | Netlify Forms `audit-request` (business name, website; `legacy/site-v1/contact.html:108-114`). Blobs stores `aa-leads`, `aa-invoices`, `aa-projects`, `aa-logos`, `aa-review-templates` (`docs/audit/notes/03-internal-tools.md` §1). Contents unknown. | Existing; to be retired | **YES** |

**Not used (by design).** Analytics, error-monitoring services, email-sending services, Google Fonts,
cdnjs and map embeds. Fonts and scripts are self-hosted (`docs/BRIEF.md:114-115`). Adding any of these
needs a new row here, an entry in the processor register (`DPDP-RULES.md` §B11) and owner approval.

**Supabase auth emails.** Supabase's built-in email sender is meant for testing and is heavily
rate-limited (unverified). A production sender is a new provider and needs owner approval. Free
alternative used in this map: Studio users sign in with email, password and TOTP (no magic-link emails),
and client-portal links are created in Studio and sent by the owner by hand (3g10).

---

## 3. Field register

### 3.0 Collection points

| ID | Collection point | Channel | A&A role | Scope | Section |
|---|---|---|---|---|---|
| `CP-01` | Contact form (the "build your quote" estimator feeds it) | Web | Fiduciary | Launch | 3a |
| `CP-02` | Website audit request form | Web | Fiduciary | Launch | 3b |
| `CP-03` | Rights, withdrawal and grievance requests | Web form, email, WhatsApp, phone | Fiduciary | Launch (intake), Later-P5 (workflow) | 3c, 3d |
| `CP-04` | Spam and abuse checks on every form (honeypot, Turnstile, rate limit) | Web | Fiduciary | Launch | 3a |
| `CP-05` | Site visits (Netlify request logs; no analytics) | Web | Fiduciary | Launch | 3j |
| `CP-06` | WhatsApp click-to-chat and WhatsApp messages | WhatsApp | Fiduciary | Launch | 3k |
| `CP-07` | Direct email, phone calls and SMS | Email, phone | Fiduciary | Launch | 3k |
| `CP-08` | Studio sign-in and user admin | Studio | Fiduciary | Later-P1 | 3e |
| `CP-09` | Lead Finder (Google Places and website analyzer) | Studio | Fiduciary | Later-P3 | 3f |
| `CP-10` | CRM: clients and contacts | Studio | Fiduciary | Later-P3 | 3g |
| `CP-11` | Quotes, invoices and payments (Razorpay) | Studio, Razorpay webhook | Fiduciary | Later-P3 | 3g |
| `CP-12` | Projects, files, approvals, activity timeline | Studio | Fiduciary | Later-P3 | 3g |
| `CP-13` | Client portal magic links | Web (portal) | Fiduciary | Later-P3 | 3g |
| `CP-14` | Site generator, DPA and handover-pack inputs | Studio | Mixed | Later-P4, Later-P5 | 3g, 3l |
| `CP-15` | Studio utilities (QR, logo, templates, SEO audit) | Studio | Fiduciary | Later-P3 | 3m |

Derived records (not collection points): consent records (3c), rights-request log (3d), audit log (3h),
breach log (3i), logs (3j). Processor-side modules: 15 (3l).

### 3a. Public contact form (`CP-01`, `CP-04`)

Scope: **Launch.** Later-P3 moves storage from `N3`/`N4` to `SB1`.

Flow at launch (final design in `docs/ARCHITECTURE.md`): browser posts to one Netlify Function
(`docs/BRIEF.md:103-105`, `:12-13`). The function checks the honeypot, verifies the Turnstile token,
applies the rate limit, validates the schema and length limits, runs the prohibited-data scan
(section 5), writes the consent record(s) to `N4`, submits the fields to Netlify Forms (`N3`) from the
server, and returns success only when both writes succeed. This fixes the legacy handler, which shows
"Thanks!" even on failure and gives a wrong email address (`legacy/site-v1/assets/main.js:23-29`).

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| CF-01 | Name | `Asha K.`, text, max 80 chars | Address the person in our reply | `C-svc` (alt. `LU-7a`, L-1) | Yes | `N3`; copy in `GM` if notifications are on; later `SB1.enquiries` | `O`; later `CO` if assigned, `RO` masked | `RT-ENQ` | `PJ-01` deletes the submission; `GM` copy by `PJ-10` | Trimmed. Never logged. |
| CF-02 | Email | `name@example.com`, max 254 chars | Reply by email; source of the consent `subject_hash` | `C-svc` | One of CF-02 or CF-03 | As CF-01 | As CF-01 | `RT-ENQ` | As CF-01 | Normalised and HMAC-hashed for the consent record (3c). Plain value never in `N4` or logs. |
| CF-03 | Phone | Indian mobile, stored E.164 (`+91` plus 10 digits) | Reply by call, SMS or WhatsApp | `C-svc` | One of CF-02 or CF-03 | As CF-01 | As CF-01 | `RT-ENQ` | As CF-01 | The notice must say we may reply on WhatsApp. No separate "preferred channel" field (brief allows none). |
| CF-04 | Business name | `Example Dental Clinic`, max 120 chars | Know which business the request is about | `NPD` for a company; `C-svc` when it is a proprietor's own name | No (Yes on the audit form) | As CF-01 | As CF-01 | `RT-ENQ` | As CF-01 | |
| CF-05 | Website or Instagram URL | `https://example.com` or `instagram.com/examplebakery`, max 300 chars | Look at the current presence before replying | `NPD` for a business site; `C-svc` for a personal handle | No (Yes on the audit form) | As CF-01 | As CF-01 | `RT-ENQ` | As CF-01 | Scheme must be http or https, or a handle. **The function never fetches it** (avoids the legacy SSRF pattern, `docs/audit/notes/03-internal-tools.md` §4 #4). Fetching happens only when the owner runs an audit in Studio. |
| CF-06 | Message | Free text, max 2,000 chars | Understand the request. The estimator's selections are appended here as text. | `C-svc` | Yes on contact; No on audit | As CF-01 | As CF-01 | `RT-ENQ` | As CF-01 | Prohibited-data scan (section 5) rejects the submission with a plain message. Never logged. |
| CF-07 | Service consent checkbox | Unticked boolean | Record consent to use CF-01 to CF-06 for the reply | It is the consent (`C-svc`) | Yes, to submit | Consent record in `N4`; flag on the submission in `N3` | `O` | `RT-CON` | `PJ-07` | Separate and unticked (`docs/BRIEF.md:150-154`). Whether a required box is still "unconditional" consent is L-1. |
| CF-08 | Marketing consent checkbox | Unticked boolean | Permission for occasional tips and offers | It is the consent (`C-mkt`) | No | Separate consent record in `N4`; flag on `N3` | `O` | `RT-MKT`, record `RT-CON` | `PJ-07` | Never pre-ticked, never bundled with CF-07. No marketing tool exists at launch. |
| CF-09 | Age declaration "I am 18 or older" | Unticked boolean | Confirm the person is not a child | Exempt purpose: confirming a person is not a child (Fourth Schedule Part B item 6; `DPDP-RULES.md` §B9) | Yes | Flag on `N3` and in the consent record | `O` | With the submission | With the submission | Wording in section 5.3. |
| CF-10 | Notice version shown | `privacy-notice v1.0 en` | Prove which notice the person saw (s.6(10)) | `NPD` on its own | Server-set | Consent record; submission | `O` | `RT-CON` | `PJ-07` | Browser sends the version it displayed; server rejects a mismatch and re-shows the current notice. |
| CF-11 | Form id and channel | `contact` / `web` | Route and report | `NPD` | Server-set | `N3`, consent record | `O` | With the record | With the record | |
| CF-12 | Submission id | UUID v4 | Link submission, consent record and later CRM record | Pseudonymous; personal data by link | Server-set | `N3`, `N4` | `O` | With the record | With the record | Safe to log. |
| CF-13 | Received at | UTC ISO timestamp | Retention clock, proof of consent time | Personal data by link | Server-set | `N3`, `N4` | `O` | With the record | With the record | Server clock (provider NTP). Sets `last_inbound_at`. |
| CF-14 | Honeypot field | Hidden text input, must be empty | Spam defence | `NPD` | Must be empty | **Not stored** | None | None | Dropped in memory | If filled, the request is dropped silently. Kept from legacy (`legacy/site-v1/contact.html:110`). |
| CF-15 | Turnstile token | Opaque string | Bot check | `SEC` | Yes (fallback below) | **Not stored, not logged** | `FN` only | None | Discarded after one siteverify call | Verify without the optional visitor-IP parameter, to send Cloudflare no more than the widget already saw (check the parameter is optional in Cloudflare's docs). Fallback when Turnstile is down: honeypot plus a stricter rate limit plus manual review. The fallback collects no extra data. |
| CF-16 | Rate-limit key | `HMAC-SHA256(IP + form id, RATE_LIMIT_SALT)`, truncated; counter and window start | Limit submissions per IP (`docs/BRIEF.md:119-120`) | `SEC` | Server-set | `N4` (launch), `SB1` (later) | `FN` only | `RT-RL` (24 h) | `PJ-02` | The raw IP is read from Netlify's client-IP header in memory and never stored by A&A. Netlify itself still sees it (`N1`). |
| CF-17 | User agent | n/a | n/a | n/a | **Not collected** | Not stored | n/a | n/a | n/a | **Decision: not stored.** Turnstile already covers bot detection, so A&A has no purpose for it. |
| CF-18 | Lawful-basis tag, purpose, language | `consent` / `service_enquiry` / `en` | Drive retention and rights handling | `NPD` on its own | Server-set | `N3`, consent record | `O` | With the record | With the record | |
| CF-19 | Status and follow-up | `new`, `replied`, `converted`, `closed`; follow-up date | Work the enquiry in Studio | Same as CF-01 | Later | `SB1` | `O`, `CO` assigned | `RT-ENQ` | `PJ-01` | Later-P3. At launch the owner tracks this in Netlify and Gmail. |

**Not collected on any public form:** raw IP, user agent, referrer, UTM parameters, device fingerprint,
location, cookies, budget, preferred contact time, file uploads.

**Draft short notice beside the form** (wording for the owner and lawyer to confirm; the full notice is
the Privacy Notice):
> We use these details only to reply to you and prepare your audit or quote. If you do not become a
> client, we delete them 12 months after your last message. They are stored with Netlify, a US company, possibly outside India. You can
> withdraw consent or ask us to delete your data at any time: [Your rights]. Complaints: [Grievance
> Redressal]. Full details: [Privacy Notice v1.0].

**Draft checkbox labels:**
- Service (required, unticked): "I agree that A&A Creations may use these details to reply to my enquiry
  and prepare my audit or quote, as described in the Privacy Notice."
- Marketing (optional, unticked): "Optional: send me occasional tips and offers by email or WhatsApp. I can
  stop these at any time."

### 3b. Website audit request form (`CP-02`)

Scope: **Launch.** Same function, same field set and same rules as 3a. Only the differences are listed.

| ID | Field | Difference from 3a | Notes |
|---|---|---|---|
| AF-04 | Business name | Required | Needed to identify the business being audited. |
| AF-05 | Website or Instagram URL | Required | The person may give a competitor's site ("Send us your website (or your competitor's)", `legacy/site-v1/index.html:263`). A competitor's public site is `NPD`. |
| AF-06 | Message | Optional | |
| AF-11 | Form id | `audit` | |
| AF-20 | Audit result (Later-P3) | New derived record in `SB1.audits`: audit id, enquiry id, URL audited, score 0-100, signals list, created at | Stores signals only (counts and booleans), never page content or screenshots. Retention: with the enquiry (`RT-ENQ`) or client (`RT-CLI`). |

The legacy audit form asked only for business name and website, with no way to reply
(`legacy/site-v1/contact.html:111-112`; `docs/audit/notes/01-public-pages.md` §4). The rebuild adds name
and phone-or-email, as the brief requires.

### 3c. Consent records

Scope: **Launch** in `N4` (one key per record, never overwritten; withdrawal is a new event key). Moves
to `SB1.consent_records` and `SB1.consent_events` in Later-P5 (insert-only RLS). Field list follows
`DPDP-RULES.md` §B2.

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| CR-01 | consent_id | UUID v4 | Identify the record | Pseudonymous | Yes | `N4` / `SB1` | `O` | `RT-CON` | `PJ-07` | |
| CR-02 | notice_id, notice_version, notice_sha256 | `pn`, `1.0`, 64 hex chars | Prove the exact notice text shown (s.6(10)) | `NPD` on its own | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | The notice registry keeps every published version's text and hash. |
| CR-03 | purpose_id | `service_enquiry` or `marketing` | One record per purpose, never bundled | `NPD` | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | |
| CR-04 | language | `en` | Record the notice language (s.5(3)) | `NPD` | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | Hindi and Marathi later. |
| CR-05 | channel, form_id | `web` / `contact`; `whatsapp`; `email` | Record how consent was given | `NPD` | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | WhatsApp and email consents are entered by the owner (launch: local register on `LP`; later: Studio). |
| CR-06 | subject_hash | `HMAC-SHA256(normalised email or phone, CONSENT_HASH_KEY)`, one per identifier given | Find a person's consents for withdrawal or a rights request without storing the plain value | Personal data (pseudonymous) | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | Never the plain email or phone. |
| CR-07 | given_at | UTC timestamp | Proof of time | Personal data by link | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | |
| CR-08 | checkbox_state_at_submit | `true` | Proof of a clear affirmative act | `NPD` | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | |
| CR-09 | submission_id | UUID (CF-12) | Link to the data the consent covers | Pseudonymous | Yes; set to null when the submission is erased | As CR-01 | `O` | `RT-CON` | `PJ-07` | |
| CR-10 | age_declared_18_plus | `true` | Record CF-09 | `NPD` | Yes | As CR-01 | `O` | `RT-CON` | `PJ-07` | |
| CR-11 | Withdrawal event: event_id, consent_id, withdrawn_at, withdrawal_channel, dsr_id | UUID, UTC timestamp, `web`/`email`/`whatsapp` | Record withdrawal without editing the original | Personal data by link | When withdrawn | As CR-01 | `O` | `RT-CON` | `PJ-07` | Append-only. Withdrawal starts the erasure clock (`RT-ENQ` withdrawal rule). |

### 3d. Data-subject requests (`CP-03`)

Scope: **Launch** for intake: a rights-request form posting to the same function into `N3` (form
`rights-request`), plus email and WhatsApp. At launch the case log is a local register on `LP`, outside
git. **Later-P5:** Studio workflow in `SB1.dsr_requests` and `SB1.dsr_actions`, following
`DPDP-RULES.md` §B8.

Timelines (from `DPDP-RULES.md` §B7, §B8):
- Published response time: **30 days**. This meets SPDI rule 5(9) (one month, in force today) and the DPDP
  cap of 90 days (Rule 14(3); its wording is unclear, `DPDP-RULES.md` §C3).
- `due_at` = `received_at` + 30 days. Studio alerts at day 20 and day 28.
- Consent withdrawal and "stop contacting me": stop use on the day the request is verified; erase from
  active stores within 7 days (A&A target; the Act says "reasonable time", s.6(6)).
- Every reply carries the Rule 9 contact block (email aacreations114119201@gmail.com, phone/WhatsApp
  +91 8454 021 541, Grievance Officer name: `TODO(real-content)`).

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| DSR-01 | dsr_id | UUID | Identify the case | Pseudonymous | Yes | `LP` register / `SB1` | `O` | `RT-DSR` | `PJ-07` | |
| DSR-02 | type | `access`, `correct`, `complete`, `update`, `erase`, `withdraw`, `nominate`, `grievance` | Route the case | `NPD` | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | |
| DSR-03 | received_at, channel | UTC timestamp; `web`/`email`/`whatsapp`/`phone`/`post` | Start the clock | Personal data by link | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | |
| DSR-04 | Requester name | Text, max 80 | Address the reply | `LAW` (handling the right is a duty under ss.11-14) | Yes | `N3` (launch form), `GM`, `LP` / `SB1` | `O` | `RT-DSR` | `PJ-07`; `GM`/`WA` by `PJ-10` | |
| DSR-05 | Requester contact (identifier used) | Email or phone that the person says we hold | Find records; send the verification code and reply | `LAW` | Yes | As DSR-04 | `O` | `RT-DSR` (plain value until closure + 12 months, then hash only) | `PJ-07` | Hashed into `subject_hash` for the lookup. |
| DSR-06 | Request details | Free text, max 2,000 | Understand what is asked (for example which data to correct) | `LAW` | No | As DSR-04 | `O` | `RT-DSR` | `PJ-07` | Prohibited-data scan applies. |
| DSR-07 | Requester relationship | `self`, `nominee`, `parent or guardian`, `authorised person` | Check who may act | `LAW` | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | |
| DSR-08 | verification_method, verified_at | `code to contact on file`, `reply from contact on file`, `known client`; UTC timestamp | Prove identity was checked | `LAW` | Yes before acting | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | **Never ask for ID documents** (`DPDP-RULES.md` §B8). At launch, with no email sender, the owner replies from `GM` or `WA` to the contact already on file. |
| DSR-09 | due_at, status | UTC date; `received`, `verifying`, `in_progress`, `done`, `refused`, `withdrawn` | Track the deadline | `NPD` | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | |
| DSR-10 | actions[] (log) | `{at, actor_id, action, system, count}` | Evidence of what was done in each system | Personal data by link | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | Append-only. Lists every system touched (section 2), including `GM` and `WA`. |
| DSR-11 | responded_at, response_ref | UTC timestamp; file or message ref | Evidence of the reply | Personal data by link | Yes | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | Access reports list every processor by name (s.11(1)(b)), from section 2. |
| DSR-12 | Nominee: name, contact, relationship (optional), nominated_at, activation event, revoked_at | Text; email or phone; `death` or `incapacity` | Let a nominee act for the person (s.14, Rule 14(4)) | `LAW` | For `nominate` only | As DSR-01 | `O` | Until revoked or the person's records are erased, then `RT-DSR` | `PJ-07` | Field-level encrypted. The nominee is a third person: tell them they were named (lawyer to confirm, L-9). |
| DSR-13 | Grievance: summary, outcome, closing note | Free text, max 2,000 | Grievance redressal (s.8(10), s.13) | `LAW` | For `grievance` only | As DSR-01 | `O` | `RT-DSR` | `PJ-07` | Reply text tells the person she may go to the Board after this route, once the Board accepts complaints (`DPDP-RULES.md` §B7). |

### 3e. Studio users (`CP-08`)

Scope: **Later-P1** (auth with mandatory TOTP, built and tested with synthetic users) and Later-P3 (real
use). Users: the owner and any collaborators (`docs/BRIEF.md:132-135`).

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| SU-01 | user_id | UUID (Supabase) | Identify the user in RLS and the audit log | Pseudonymous | Yes | `SB2` | `O`; self | `RT-USR` | Supabase admin delete | Kept in audit entries after the account is deleted. |
| SU-02 | Email | `name@example.com` | Sign-in identifier, security notices | Owner: own data; collaborator: `LU-7i` if employee, else `LU-7a` (L-8) | Yes | `SB2` | `O`; self | `RT-USR` | Supabase admin delete | |
| SU-03 | Display name | `Amey` | Show who did what | As SU-02 | No | `SB1.profiles` | All Studio users | `RT-USR` | Row delete | |
| SU-04 | Password hash | Managed by Supabase Auth | Authentication | As SU-02 | Yes | `SB2` | Nobody (A&A code never reads it) | `RT-USR` | With the account | Passwords are sensitive data under SPDI rule 3 (`DPDP-RULES.md` §B14). Never logged or emailed. |
| SU-05 | TOTP factor (secret, factor id, friendly name) | Managed by Supabase Auth | Mandatory MFA | As SU-02 | Yes | `SB2` | Nobody (secret); `O` sees factor status | `RT-USR` | Unenrol and account delete | A second factor as backup is advised (Supabase support for several TOTP factors: unverified). |
| SU-06 | Role | `owner`, `collaborator`, `read_only` | Role-based access | `NPD` on its own | Yes | `SB1.profiles` | `O`; self | `RT-USR` | Row delete | Role changes write an audit event. |
| SU-07 | Status, invited_by, invited_at, offboarded_at | `active`/`disabled`; UUID; timestamps | Lifecycle | Personal data by link | Yes | `SB1.profiles` | `O` | `RT-USR` | Row delete | |
| SU-08 | Sessions: session id, created_at, refreshed_at, assurance level, IP, user agent | Managed by Supabase Auth | Session control | `SEC` | Yes | `SB2` | `O` (dashboard) | `RT-SES` | Managed by Supabase; sign-out revokes | IP and user agent are held by Supabase, not copied by A&A (unverified which columns exist). |
| SU-09 | last_sign_in_at | Timestamp | Spot unused accounts | `SEC` | Yes | `SB2` | `O` | `RT-USR` | With the account | |
| SU-10 | Security events (sign-in, MFA failure, RLS denial, export) | See 3j `SE-*` | Detect misuse (Rule 6(1)(c)) | `SEC` | Yes | `SB1.security_events` | `O` | `RT-SEC` | `PJ-08` | IP stored only as `ip_hash`. |

Session proposal (owner to confirm): access token 1 hour, sign-in session at most 12 hours, idle timeout
30 minutes. Supabase's session time-box and inactivity settings may be paid-plan features (unverified):
**PAID - needs owner approval**. Free alternative: enforce the limits in every Studio server check, using
the session's start time.

### 3f. Leads from Google Places (`CP-09`)

Scope: **Later-P3.** The brief says store only business information, not private individuals' data, and
respect robots.txt (`docs/BRIEF.md:184-187`).

**Business data or personal data?** A company's or LLP's listing is business data (`NPD`). A sole
proprietor's listing can hold personal data: the business name may be the person's name, the phone may be
a personal mobile, and the address may be a home (`docs/audit/notes/03-internal-tools.md` §5). Whether
data the person published on Google is outside the Act under s.3(c)(ii) is unconfirmed
(`DPDP-RULES.md` §C8). If it is not outside the Act, neither consent nor s.7(a) obviously covers cold
outreach (L-2). So the design keeps Places content out of long-term storage.

**Google terms (as understood; unverified; check the current Maps Service Specific Terms before
Phase 3):** `place_id` may be stored indefinitely. Most other Places content may not be stored long term.
Places data shown without a Google map needs Google attribution. The legacy tool stores name, phone,
address and rating forever with no attribution (`legacy/site-v1/netlify/functions/find-leads.js:102-114`).

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| LD-01 | place_id | Google place id string | Re-fetch the listing; de-duplicate (upsert on unique `place_id`) | `NPD` for a company; personal by link for a proprietor | Yes | `SB1.leads` | `O`, `CO`, `RO` | `RT-LEAD` | `PJ-03` | Merge rule ported from `legacy/site-v1/netlify/functions/find-leads.js:20-35`. |
| LD-02 | Search category and area | `dentist`, `Andheri West, Mumbai` | Group and filter leads | `NPD` | Yes | `SB1.leads` | `O`, `CO`, `RO` | `RT-LEAD` | `PJ-03` | Owner-entered search text, not Google content. |
| LD-03 | Display cache: name, address, phone, website, rating, review count | As returned by Places | Show the listing while working the lead | `NPD` or personal (proprietor); see above | No | `SB1.lead_place_cache` with `cached_at` | `O`, `CO`; `RO` masked phone and address | `RT-LCACHE` (30 days, subject to Google terms) | `PJ-03` | Refreshed by a Place Details call on view. Google attribution shown. Phone and address masked in lists; reveal is audit-logged. Not exported by default. |
| LD-04 | Website score and signals | `0-100`; list of signal codes; `no_website` flag | Rank leads by how outdated the site is | `NPD` | Yes | `SB1.leads` | `O`, `CO`, `RO` | `RT-LEAD` | `PJ-03` | Derived by A&A's analyzer (`legacy/site-v1/netlify/functions/lib/website-analyzer.js:20-62`, port with fixes). Page content is never stored. Analyzer must check robots.txt first. |
| LD-05 | Suggested platforms | `Practo, Justdial, Google Business` | Suggest listings for no-website leads | `NPD` | No | `SB1.leads` | `O`, `CO`, `RO` | `RT-LEAD` | `PJ-03` | Whole-word matching fix (`docs/audit/notes/03-internal-tools.md` §6.3). |
| LD-06 | Status and status history | One pipeline (`docs/BRIEF.md:188-189`) | Track the lead | Personal by link for a proprietor | Yes | `SB1.leads`, `SB1.lead_events` | `O`, `CO`, `RO` | `RT-LEAD` | `PJ-03` | |
| LD-07 | Contact person name (owner-entered) | `Asha K.` | Address the person after first contact | `LU-7a` only if the person gave it to A&A; otherwise unclear (L-2) | No | `SB1.leads` | `O`, `CO` | `RT-LEAD` | `PJ-03` | Enter only after the person has spoken to A&A. |
| LD-08 | Notes | Free text, max 1,000 | Working notes | Personal by link | No | `SB1.lead_notes` | `O`, `CO` | `RT-LEAD` | `PJ-03` | Facts about the business only. Prohibited-data scan. No opinions about individuals. |
| LD-09 | Follow-up reminders | Date, channel (`call`, `whatsapp`, `email`, `visit`), assignee UUID, done flag | Remind the owner to follow up | Personal by link | No | `SB1.lead_followups` | `O`, assigned `CO` | `RT-LEAD` | `PJ-03` | |
| LD-10 | Outreach log | Date, channel, outcome (`no_answer`, `interested`, `not_interested`, `do_not_contact`) | Evidence of what contact was made; drives `RT-LEAD` | Personal by link | Yes per contact | `SB1.lead_events` | `O`, `CO` | `RT-LEAD` | `PJ-03` | The first message to a lead should include a short notice link and "reply STOP to opt out". |
| LD-11 | Do-not-contact entry | `place_id` plus `subject_hash` of the phone or email | Never contact this person again | `LAW`/objection honoured (L-2) | When asked | `SB1.suppression` | `O` | `RT-SUP` | `PJ-03` (yearly review) | Hashed values only. Checked before any outreach and before any Places import is saved. |
| LD-12 | "Individual, do not store" flag | `place_id` on a skip list | Drop listings that are clearly a private person, not a business | `NPD` (id only) | When needed | `SB1.lead_skip` | `O` | `RT-SUP` | `PJ-03` | Implements "store only business information". |
| LD-13 | CSV export | File on `LP` | Offline work | Same as the fields exported | No | `LP` | `O` | `RT-EXP` (30 days) | `PJ-10` (manual) | Phone and address excluded by default. Export writes an audit event. Cells starting `=`, `+`, `-`, `@` are neutralised (`docs/audit/notes/03-internal-tools.md` §4 #19). |
| LD-14 | Handoff to the site generator | Lead id only | Prefill a site spec | `NPD` (id) | No | In memory | `O`, `CO` | None | n/a | Replaces the legacy `sessionStorage` copy of the full lead JSON (`legacy/site-v1/leads-tool.html:478`). |

**As built in the local Studio (SQLite on `LP`, migration `007_lead_finder_audit.sql`).** The table above is
the Supabase design. Today's local Studio stores:

| Table | Holds | Retention | Notes |
|---|---|---|---|
| `finder_searches` | Category, area text or map point, radius, source (`osm` or `google`), result count, time | `RT-FIND` (30 days) | Reused for 24 hours for the same query, so a repeat search does not call the source again. |
| `finder_results` | Each result of a search: OSM id or Google `place_id`, name, kind, address, phone, email, website, Instagram, map point | `RT-FIND` (30 days; deleted with its search) | Cache only. Not copied anywhere else unless the owner adds the result as a lead. At most 200 per search. |
| `finder_geocodes` | Area text, the point Nominatim returned, its label | `RT-FIND` (30 days) | Saves repeat Nominatim calls. |
| `leads` (rows the owner adds from a search) | OSM: name, phone, email, website, address and city as mapped, plus an "OpenStreetMap contributors, ODbL" note. Google: name, `place_id` (`source_ref`), the owner's area text, industry and tags only; phone, website and address are **not** copied (the owner opens the Maps listing from the link in the notes) | `RT-LEAD` | De-duplicated against leads and clients by source id, phone, website host and name plus area. Google name storage is an owner decision (see `apps/studio/docs/lead-finder-and-audit.md`). |
| `site_audits` | Audited URL, final URL after redirects, optional lead id, score, findings (check results and plain-English text; no page content, no phone or email values), timings and sizes | With the lead (`RT-LEAD`); audits of a deleted lead keep only the URL and findings (lead id set to empty) | Page content is read in memory only. Respects robots.txt. SSRF guard (public addresses only, ports 80 and 443). |

The purge runs when Find leads is opened or used: searches, their results and geocodes older than 30 days
are deleted.

Other law to check before outreach starts: TRAI's rules on unsolicited commercial calls and SMS (TCCCPR
2018 and later amendments) and WhatsApp's own business-messaging policy. Not researched here (L-3).

### 3g. Clients, contacts, quotes, invoices, payments, projects, files, approvals, portal links, timeline

Scope: **Later-P3.** Fixes the legacy model, where client identity is copied as free text into invoices
and projects (`docs/audit/notes/03-internal-tools.md` §7). Pipeline stages from `docs/BRIEF.md:188-189`.
Numbering `AA-Q-0001` and `AA-INV-0001` from `docs/BRIEF.md:190-191`.

#### g1. Client (business)

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| CL-01 | client_id | UUID | Link everything | Pseudonymous | Yes | `SB1.clients` | `O`, `CO` assigned, `RO` | `RT-CLI` | `PJ-04` | |
| CL-02 | Business name, legal name (optional), category, city | Text | Identify the client | `NPD` for a company; `LU-7a` for a proprietor | Business name yes | `SB1.clients` | `O`, `CO`, `RO` | `RT-CLI`; on invoices `RT-INV` | `PJ-04` | Legal name and city are printed on invoices. |
| CL-03 | Website, Instagram | URL | Project context | `NPD` / `LU-7a` | No | `SB1.clients` | `O`, `CO`, `RO` | `RT-CLI` | `PJ-04` | |
| CL-04 | GSTIN | 15 chars | Required on a GST tax invoice when the client is GST-registered (only if A&A is GST-registered; CA-1) | `LAW` (GST, CA to confirm) | No; only when the client asks for a GST invoice | `SB1.clients`, field-level encrypted | `O` | `RT-INV` | `PJ-04` after `RT-INV` | **Characters 3-12 of a GSTIN are the holder's PAN.** For a sole proprietor that is a personal PAN. Never parse it, never use it as a search key, mask it in lists. See section 5. |
| CL-05 | Billing address and place of supply (state code) | Text, max 300; `27` (Maharashtra) | Tax invoice details | `LAW` (CA-2) | Only when the invoice needs it | `SB1.clients`, field-level encrypted | `O` | `RT-INV` | `PJ-04` after `RT-INV` | Often a home address for a proprietor. |
| CL-06 | Pipeline stage, source | `Quoted`; `enquiry`/`lead`/`referral` | Track the deal | `NPD` / personal by link | Yes | `SB1.clients` | `O`, `CO`, `RO` | `RT-CLI` | `PJ-04` | |
| CL-07 | DPA and handover records | DPA status, signed date, signatory name and designation, file ref; client's grievance contact for their own site | Processor-role paperwork (`docs/BRIEF.md:164-168`) | `LU-7a` (L-8) | For processor engagements | `SB1.client_compliance`, files in `SB3` | `O` | `RT-PRJ` after the engagement ends (DPA kept for the dispute window) | `PJ-06` | The client's grievance contact is published on the client's own site. |

#### g2. Contact (person at a client or enquirer who became a client)

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| CT-01 | contact_id, client_id | UUIDs | Link | Pseudonymous | Yes | `SB1.contacts` | `O`, `CO` assigned, `RO` | `RT-CLI` | `PJ-04` | |
| CT-02 | Full name, role (optional) | `Asha K.`, `Owner` | Address and know who decides | `LU-7a` (or `C-svc` carried from the enquiry) | Name yes | `SB1.contacts` | `O`, `CO`, `RO` | `RT-CLI`; on invoices `RT-INV` | `PJ-04` | |
| CT-03 | Email, phone | As CF-02, CF-03 | Project communication, invoice delivery, breach notices | `LU-7a` | At least one | `SB1.contacts` | `O`, `CO`; `RO` masked | `RT-CLI` | `PJ-04` | Also the registered contact for breach notices (Rule 7(1)). |
| CT-04 | Uses WhatsApp | Boolean | Pick the channel | `LU-7a` | No | `SB1.contacts` | `O`, `CO` | `RT-CLI` | `PJ-04` | |
| CT-05 | Marketing permission | Link to a `C-mkt` consent record | Only send marketing with permission | `C-mkt` | No | `SB1.contacts` (ref) | `O` | `RT-MKT` | `PJ-07` | |
| CT-06 | last_inbound_at | Timestamp | Retention clock (s.8(11)) | Personal by link | Yes | `SB1.contacts` | `O` | `RT-CLI` | `PJ-04` | Updated when the person contacts A&A. |
| CT-07 | Notes | Free text, max 1,000 | Working notes | Personal by link | No | `SB1.contact_notes` | `O`, `CO` assigned | `RT-CLI` | `PJ-04` | Prohibited-data scan. Never passwords or ID numbers. |

#### g3-g5. Quotes, invoices, payments

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| QT-01 | Quote number, client_id, contact_id | `AA-Q-0001`; UUIDs | Identify the quote | Personal by link | Yes | `SB1.quotes` | `O`, `CO` assigned | `RT-QUO` | `PJ-05` | One Postgres sequence per series, inside a transaction (`docs/audit/notes/03-internal-tools.md` §6.5). |
| QT-02 | Line items, discount, tax toggles, totals, valid until | Package and add-on keys from the single pricing file; INR | Price the work | `NPD` on its own | Yes | `SB1.quotes` | `O`, `CO` assigned, `CLP` (own) | `RT-QUO` | `PJ-05` | Server recomputes prices from the pricing file (legacy trusted the browser, `legacy/site-v1/netlify/functions/invoices.js:104-118`). |
| QT-03 | Acceptance: accepted_at, accepted_by (contact_id), method | Timestamp; UUID; `email`/`whatsapp`/`signed` | Evidence of acceptance (`legacy/site-v1/terms.html:106`) | `LU-7a` | When accepted | `SB1.quotes` | `O` | `RT-PRJ` once accepted | `PJ-06` | |
| QT-04 | Quote PDF | File | Send to client | Personal by link | No | `SB3`, `GM` (sent copy), `LP` | `O`, `CLP` (own) | `RT-QUO` / `RT-PRJ` | `PJ-05` / `PJ-10` | |
| IN-01 | Invoice number, type, quote_id | `AA-INV-0001`; `deposit`/`final`/`full` | Tax and payment record | `LAW` | Yes | `SB1.invoices` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | Store the full quote and derive deposit and balance (legacy halved prices in the browser, `legacy/site-v1/invoices.html:275-278`). |
| IN-02 | Recipient name, address, GSTIN, place of supply | Copied from CL-02, CL-04, CL-05 at issue time | Legally required invoice contents (CA-2) | `LAW` | As GST rules need | `SB1.invoices`, encrypted fields | `O` | `RT-INV` | `PJ-05` after `RT-INV` | Snapshot, so later edits to the client do not change issued invoices. |
| IN-03 | Line items with SAC code, tax lines (CGST/SGST/IGST), totals, issue date, due date, status, amount paid | INR | Tax and payment record | `LAW` | Yes | `SB1.invoices` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | SAC code and tax split only if A&A is GST-registered (CA-1). |
| IN-04 | Invoice PDF | File | Send and keep | `LAW` | Yes | `SB3`, `GM` (sent), `LP` (copy) | `O`, `CLP` (own) | `RT-INV` | `PJ-05` / `PJ-10` | |
| PY-01 | payment_id, invoice_id, provider | UUID; `razorpay`/`upi`/`bank_transfer`/`cash` | Match payment to invoice | `LAW` | Yes | `SB1.payments` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | |
| PY-02 | Razorpay ids | `plink_...`, `order_...`, `pay_...`; webhook event id | Reconcile with Razorpay; idempotent webhooks | `LAW` | For Razorpay payments | `SB1.payments` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | Webhook signature verified. |
| PY-03 | Amount, currency, status, paid_at | Paise integer; `INR`; `captured`; timestamp | Payment record | `LAW` | Yes | `SB1.payments` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | |
| PY-04 | Manual payment reference | Last 4 characters of the transaction reference only | Match a UPI or bank transfer | `LAW` | No | `SB1.payments` | `O` | `RT-INV` | `PJ-05` after `RT-INV` | **Never** the payer's UPI ID, account number, IFSC or card details. |
| PY-05 | Razorpay webhook payload | n/a | n/a | n/a | **Not stored** | Parsed in memory with an allow-list (PY-02, PY-03) | `FN` | None | Discarded | The payload holds payer email, phone, UPI ID and card metadata. Never stored, never logged. |

#### g6-g11. Projects, tasks, files, approvals, portal links, timeline

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| PR-01 | Project: id, client_id, type, package, stage, start, due | UUID; `Website`; `Growth`; pipeline stage; dates | Deliver the work | Personal by link | Yes | `SB1.projects` | `O`, `CO` assigned, `RO`, `CLP` (status only) | `RT-PRJ` | `PJ-06` | |
| PR-02 | Milestones, tasks (title, assignee, status, due), handover checklist, pre-launch DPDP checklist | Text, UUIDs, flags | Run the project | Personal by link (assignee) | Yes | `SB1.project_tasks` | `O`, `CO` assigned, `CLP` (milestones only) | `RT-PRJ` | `PJ-06` | The legacy "Collect KYC documents (FSSAI, PAN, GST, bank details, Aadhaar)" step (`legacy/site-v1/projects.html:194`) must be rewritten (section 5). |
| PR-03 | Project notes | Free text, max 2,000 | Working notes | Personal by link | No | `SB1.project_notes` | `O`, `CO` assigned | `RT-PRJ` | `PJ-06` | Prohibited-data scan. Never client passwords (section 5.2). |
| FL-01 | File metadata: id, project_id, uploaded_by, name, MIME type, size, sha256, scan status, purpose tag, uploaded_at | UUIDs, text, numbers | Manage client assets | Personal by link | Yes | `SB1.files` | `O`, `CO` assigned, `CLP` (files shared with the client) | `RT-FILE` | `PJ-06` | Size and type limits, virus-scan hook (`docs/BRIEF.md:208`). |
| FL-02 | File content | Logos, photos, copy, client data exports | Build the site | Depends on content | No | `SB3` private bucket | As FL-01 | `RT-FILE` | `PJ-06` | Files can hold anything: photos of people, customer lists. Ask clients not to send customer lists unless a DPA covers it. |
| AP-01 | Approval: id, project_id, item, requested_at, decided_at, decision, decided_by (contact_id), comment, evidence ref | UUIDs, timestamps, `approved`/`changes`, text | Evidence of sign-off | `LU-7a` | Yes per approval | `SB1.approvals` | `O`, `CO` assigned, `CLP` (own) | `RT-PRJ` | `PJ-06` | The brief's portal is read-only (`docs/BRIEF.md:192-193`). At Later-P3 the owner records approvals from the client's email or WhatsApp reply. An approve button in the portal is an owner decision (O-7). |
| PL-01 | Portal link: link_id, project_id, contact_id, token_hash, created_by, created_at, expires_at, revoked_at, last_used_at, use_count | UUIDs; SHA-256 of a 32-byte random token; timestamps | Read-only client view (`docs/BRIEF.md:192-193`) | `LU-7a` | Yes per link | `SB1.portal_links` | `O` | `RT-LINK` | `PJ-06` | Only the hash is stored. The token travels in the URL **fragment** (`#t=...`), so it never reaches server or CDN logs. The page posts it to a function, which sets a short session cookie (HttpOnly, Secure, SameSite=Strict) for one project. The owner sends the link by hand (no email sender). Every use writes an audit event. |
| TL-01 | Activity timeline event: id, client_id, project_id, occurred_at, actor_id, type, short summary | UUIDs; `whatsapp_received`, `quote_sent`; text max 200 | One timeline per client (`docs/BRIEF.md:189`) | Personal by link | Yes | `SB1.activity` | `O`, `CO` assigned | `RT-PRJ` (project events) or `RT-CLI` (client events) | `PJ-04`/`PJ-06` | References only. Message bodies stay in `GM` or `WA`, never copied in. |

### 3h. Audit log (append-only)

Scope: **Later-P1** (table, policies and tests), used from Later-P3. Required by `docs/BRIEF.md:130` and
Rule 6(1)(c) (`DPDP-RULES.md` §B4). No plain-text personal data.

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| AL-01 | event_id, occurred_at | UUID; UTC timestamp | Order and identify events | `SEC` | Yes | `SB1.audit_log` | `O` only (Settings, audit log viewer) | `RT-AUD` | `PJ-08` only | Database clock. |
| AL-02 | actor_type, actor_id, actor_role | `user`/`system`/`portal`/`job`; UUID; `owner` | Who acted | `SEC` | Yes | As AL-01 | `O` | `RT-AUD` | `PJ-08` | UUIDs, never emails. |
| AL-03 | action | `read`, `reveal`, `export`, `create`, `update`, `delete`, `sign_in`, `mfa_enrol`, `role_change`, `purge_run`, `dsr_action` | What happened | `SEC` | Yes | As AL-01 | `O` | `RT-AUD` | `PJ-08` | Reads and reveals of personal data are logged, not only writes. |
| AL-04 | target_type, target_id | `contacts`; UUID | What it happened to | `SEC` | Yes | As AL-01 | `O` | `RT-AUD` | `PJ-08` | After the target is erased the id is an orphan, which is fine. |
| AL-05 | result, reason_code | `allowed`/`denied`; `dsr_erase`, `retention` | Outcome and why | `SEC` | Yes | As AL-01 | `O` | `RT-AUD` | `PJ-08` | |
| AL-06 | changed_fields | `["phone"]` | What changed | `SEC` | On update | As AL-01 | `O` | `RT-AUD` | `PJ-08` | Field **names** only, never old or new values. |
| AL-07 | request_id, ip_hash | UUID; `HMAC(IP, LOG_HASH_KEY)` | Tie to security events | `SEC` | Yes | As AL-01 | `O` | `RT-AUD` | `PJ-08` | |
| AL-08 | prev_hash | SHA-256 of the previous row | Detect tampering | `NPD` | Optional | As AL-01 | `O` | `RT-AUD` | `PJ-08` | Hash chain is a proposal. |

Controls: insert-only for every role; no update or delete grants; purge only through `PJ-08` under its own
database role; RLS tests prove that a collaborator and a read-only user cannot read it.

### 3i. Breach log

Scope: **Launch** as a local register on `LP` (template in docs; the filled register is never committed).
**Later-P5:** `SB1.breaches` in the compliance centre. Fields from `DPDP-RULES.md` §B5. No plain personal
data: affected people are referenced by count and subject ids.

| ID | Field | Example format | Purpose | Lawful basis | Required? | Where stored | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| BR-01 | incident_id, detected_at, aware_at | UUID; UTC timestamps | Clocks start at `aware_at` | `LAW` (s.8(6), Rule 7; CERT-In) | Yes | `LP` / `SB1` | `O` | `RT-BRE` | `PJ-08` | |
| BR-02 | reported_cert_in_at | Timestamp | CERT-In report **within 6 hours** of noticing (in force today) | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | Whether CERT-In binds a one-person agency is open (`DPDP-RULES.md` §C9). |
| BR-03 | board_initial_at, board_detailed_due_at, board_detailed_at, extension_requested_at | Timestamps; due = `aware_at` + 72 h | Board: first report without delay, detailed report **within 72 hours** (from 13 May 2027) | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | Board reporting channel not yet published (`DPDP-RULES.md` §C12). |
| BR-04 | persons_affected_count, subject_ids[] | Integer; UUIDs | Who must be told | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | Contacts are looked up from source records at send time, not copied here. |
| BR-05 | data_items[], systems[] | Field ids from this map; system ids from section 2 | Scope of the breach | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | This map makes this step fast. |
| BR-06 | cause, actor_findings, mitigation, remediation | Free text, no personal data | Rule 7(2)(b) report contents | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | |
| BR-07 | principal_notices_sent_at, notice channel per subject id | Timestamps | Prove each person was told without delay (Rule 7(1)) | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | |
| BR-08 | client_notified_at | Timestamp | Processor cases: tell the client within **24 hours** (A&A's DPA figure, not a legal one) | Contract | For processor cases | As BR-01 | `O` | `RT-BRE` | `PJ-08` | |
| BR-09 | closed_at, lessons | Timestamp; text | Close the case | `LAW` | Yes | As BR-01 | `O` | `RT-BRE` | `PJ-08` | |

### 3j. Server logs and error logs

Scope: **Launch** (`N1`, `N2` logs) and **Later-P1** (`SB4`, `SB1.security_events`).

| Log source | What it can contain | Our rule | Kept for | Our copy |
|---|---|---|---|---|
| `N1` Netlify CDN request logs | Visitor IP, user agent, URL, referrer | Not in A&A's control. Keep personal data out of URLs so these logs hold none of it. Disclose in the Privacy Notice. | Netlify's own policy (unverified) | None on the free plan (log drains appear to be a higher-plan feature, unverified) |
| `N2` Netlify Function logs | Whatever our code prints | Structured allow-list logger (rules below) | Short; provider-set (unverified) | Security events go to `N4` at launch, `SB1` later |
| `N3` Netlify Forms dashboard | Submissions | Treated as a data store (3a), not a log | Until `PJ-01` | n/a |
| `SB4` Supabase API, database, auth logs | Request paths, query strings, IPs, Postgres errors | Never put email or phone in query strings: look people up by id, or through a POST/RPC with the hashed identifier. Strip Postgres `detail` and `hint` (they echo values). | Short on the free plan (unverified) | `SB1.security_events` |
| `SB1.security_events` (ours) | Event type, time, actor id, `ip_hash`, country code, outcome | No plain personal data | `RT-SEC`: 1 year | Is the copy |
| Browser console | Client-side errors | No personal data printed; no third-party error tracker | n/a | None |

Security event fields (`SE-*`, Later-P1): `event_id`, `occurred_at`, `type` (`form_rejected`,
`rate_limited`, `turnstile_failed`, `sign_in_failed`, `mfa_failed`, `rls_denied`, `export`,
`portal_link_used`, `purge_run`), `actor_id` (if any), `ip_hash` (`LOG_HASH_KEY`), `country` (from the
platform's geo header, if available), `outcome`, `request_id`. At launch these go to `N4`, which is not in
India and may not meet CERT-In's 180-day-in-India rule (O-5, L-5).

**Redaction rules (apply to all server code, tested in CI):**
1. One logger with an allow-list of keys: `ts`, `level`, `fn`, `request_id`, `route`, `outcome`,
   `status`, `duration_ms`, `error_code`, `counts`. Any other key is dropped.
2. Never log: request bodies, query strings, headers (`Authorization`, `Cookie`, client-IP headers),
   names, emails, phones, messages, submitted URLs, Turnstile tokens, portal tokens, Razorpay payloads or
   signatures, API keys, Places responses, Postgres `detail`/`hint`, or upstream error text copied
   verbatim (legacy pattern at `legacy/site-v1/netlify/functions/find-leads.js:60`, `:130`).
3. The browser gets a generic message and the `request_id`, never `err.message` (legacy returned it from
   every function, `docs/audit/notes/03-internal-tools.md` §4 #14).
4. IPs appear only as `ip_hash` (security events) or not at all.
5. No personal data in any URL (also a privacy rule for this project).
6. A unit test sends a payload full of fake personal data through every function and fails if any of it
   appears in the captured log output.
7. No third-party error monitoring at launch. Adding one is a new section 2 row and needs owner approval.
8. Local development uses the same logger and synthetic data only.

### 3k. WhatsApp click-to-chat and other direct channels (`CP-06`, `CP-07`)

Scope: **Launch.**

| ID | Field or event | What is collected, and by whom | Purpose | Lawful basis | Where it lives | Who can see | Retention | Deletion method | Notes |
|---|---|---|---|---|---|---|---|---|---|
| WA-01 | Click on the floating button (`wa.me/918454021541?text=...`, `docs/BRIEF.md:102`) | **Nothing by A&A.** On click, WhatsApp/Meta sees the visitor's IP and device and the prefilled text. | Open a chat | n/a for A&A | Meta | Meta | n/a | n/a | The prefilled text holds no personal data (legacy text: `legacy/site-v1/index.html:309-311`). Disclose in the Privacy Notice. |
| WA-02 | Message received | Phone number, WhatsApp profile name, photo and "about" (set by the person), message text, media, timestamps | Reply to the enquiry | `LU-7a` (the person started the contact) | `WA` on the owner's phone; Meta servers; Google Drive if chat backup is on | `O` | `RT-MAN` (follows `RT-ENQ` or `RT-CLI`) | Manual chat delete (`PJ-10`) | First reply uses a template with a short notice link. Never ask for ID, bank or card details on WhatsApp (section 5). |
| WA-03 | Marketing permission given in chat | "Reply YES for occasional offers" | Marketing | `C-mkt` | Consent record (3c), entered by the owner; chat stays in `WA` | `O` | `RT-MKT` | `PJ-07` | Withdrawal: "reply STOP", recorded as a withdrawal event. |
| WA-04 | Saved phone contact | Name and number in the phone's contacts | Recognise the person | `LU-7a` | `PH`; synced to Google or Apple if on | `O` | `RT-MAN` | Manual | Do not save enquirers as contacts unless they become clients. |
| PH-01 | Phone call or SMS | Number, time, duration; SMS text | Reply to the enquiry | `LU-7a` | `PH` | `O` | `RT-MAN` | Manual | |
| EM-01 | Direct email to aacreations114119201@gmail.com | Sender address, name, content, attachments | Reply to the enquiry | `LU-7a` | `GM` | `O` | `RT-MAN` | Manual, Gmail label plus monthly purge (`PJ-10`) | First reply includes a short notice link. |

WhatsApp and Gmail cannot be purged by our code. `PJ-10` is a monthly manual checklist (a calendar
reminder at launch, a Studio task later). Owner choices to confirm (O-4): personal WhatsApp or the
WhatsApp Business app; chat backup on or off (and end-to-end encrypted backup, if available, unverified);
disappearing messages as a default for new chats.

### 3l. Processor-side modules (client sites and tools)

Scope: **Later-P4.** The client is the Data Fiduciary. A&A is a processor only where it hosts, operates
or can access the data (1.2). Each module's README must carry a DPDP note listing these fields
(`docs/BRIEF.md:203-209`). The handover pack is generated from this table, so the client gets: field list,
notice and consent text, retention suggestion and breach contacts. Default storage: the client's own
accounts (`CL`), India region where the provider offers one.

| Module | Personal data it touches (fields) | Whose data | Suggested retention for the client's handover pack | Notes and limits |
|---|---|---|---|---|
| contact-and-lead-form | Name, phone or email, message, consent flags, notice version, consent record (as 3a, 3c) | Client's visitors | 12 months after last contact if no sale | Same function design as 3a. Replaces the legacy generated form with no notice or consent (`legacy/site-v1/netlify/functions/lib/components.js:199-206`). |
| booking/appointments | Name, phone, email, service, date and time slot, optional note, booking status, reminders sent | Client's customers | 12 months after the appointment, unless the client's sector law needs longer (client decides) | **Clinic template:** no free-text "reason for visit" by default, because it collects health data (sensitive under SPDI rule 3). If a client insists, stop and ask the owner. |
| online payments (Razorpay) | Order id, payment ids, amount, status; customer name, email and phone passed to Razorpay checkout as prefill | Client's customers | Client's tax period (client's CA) | Hosted checkout or payment links only (`docs/BRIEF.md:71`). No card, UPI ID or bank data stored. Webhook allow-list as PY-05. |
| catalog/menu | None | n/a | n/a | Order enquiries go through the contact form or WhatsApp. |
| WhatsApp click-to-chat and catalog | None collected by the site; chats land on the client's WhatsApp | Client's customers | Client's choice | Same disclosure as WA-01. |
| reviews display | Reviewer display name, rating, text, date, avatar URL (from Google or entered by the client) | Reviewers | While displayed | Google reviews: follow Google's display and attribution terms (unverified). Client-entered testimonials need the author's permission; first name and initial suggested. Never invent reviews (`docs/BRIEF.md:39-41`). |
| gallery | Images, which may show identifiable people | People in photos | While displayed | Client confirms permission from people shown. Strip EXIF location on upload. |
| multi-language | Language preference on the visitor's device | Visitors | Device only | Not sent to a server. |
| cookie/consent manager | Visitor's choices (on device), optional server consent record (as 3c) | Visitors | Consent record as `RT-CON` | Default: no non-essential cookies, so no banner needed (`docs/BRIEF.md:169-170`). |
| SEO and schema helpers | The client's public business contact (phone, email, address) in JSON-LD | The client (proprietor) | While published | Published only with the client's approval. A home address is optional, never default. |
| analytics (privacy-first) | Aggregate page views, referrer domain, device class; no IP stored, no cookies | Visitors | 12 months of aggregates | If a third-party tool is chosen, it becomes a `CL` row and needs the client's consent decision. No tracking on sites likely used by children (`DPDP-RULES.md` §B9). |
| auth for client portals | Email, password hash or one-time code, MFA factor (optional), sessions, audit events | Client's users | Account life, then 30 days | As 3e and 3h, inside the client's project. |
| file upload | File content and metadata (name, type, size, hash, scan status, uploader) | Uploaders and anyone in the files | Client's choice; suggest 90 days after the purpose ends | Size and type limits, virus-scan hook, private storage (`docs/BRIEF.md:208`). |
| admin dashboard kit | Client staff accounts (email, role), audit log | Client's staff | Account life; audit log 1 year minimum (Rule 6(1)(e)) | As 3e, 3h. |
| email/notification sender | Recipient email or phone, message content, delivery status | Client's customers and staff | Delivery logs 30 days | Provider not chosen. Any provider is a new `CL` row and a sub-processor in the DPA. |
| **Site generator inputs** (`CP-14`, A&A side) | Business name, category, services, colours, the client's contact (phone, WhatsApp, email, address), hours, languages, testimonial quotes with author names, gallery labels (`legacy/site-v1/site-builder.html:330-358`) | The client (A&A as Fiduciary, `LU-7a`); testimonial authors (A&A as Processor) | With the project (`RT-PRJ`); the client owns the output repo or zip | Stored in `SB1.site_specs`. Default trust points that state unchecked facts ("Licensed & experienced", `legacy/site-v1/netlify/functions/lib/site-templates.js:24`) become owner-confirmed fields. |

**Site generator as built in the local Studio (SQLite on `LP`, migration `009_sitegen.sql`).** One spec per
client project in `sites` (spec JSON: the client's business name, contact numbers, email, address, hours,
catalogue, photo file names and alt text, real testimonials only, privacy-notice contact) and its last 20 saved
versions in `site_versions`. Uploaded photos and logos are stored under `<STUDIO_DATA_DIR>/sites/<site id>/images/`
(never in git) after the bytes are checked and EXIF, XMP and text metadata (camera, GPS location, comments) are
stripped. Preview builds live in memory only (at most 8, for the signed-in session). The zip download is an
`RT-EXP` file on `LP`. Retention `RT-SITE`: deleted with the client (database cascade), on a verified erasure request for the client
(including a restricted erasure that keeps the business record for tax), by a retention purge that removes the
client, or by the owner with "Delete website". The photo folder is removed right after each of these. Every save, restore, upload, delete and zip download writes an audit event (field names only, no values).
See `apps/studio/docs/site-generator.md`.

Template flag: `audience_may_include_children` (education and coaching templates) switches on a
parental-consent flow and switches off any analytics (`DPDP-RULES.md` §B9).

### 3m. Studio utilities (`CP-15`)

Scope: **Later-P3.**

| Utility | Personal data | Stored? | Notes |
|---|---|---|---|
| QR generator | Payload may hold a person's name, phone, email or the client's UPI ID | No. Built in the page; never sent to a server or logged. | The legacy tool shows the owner's own name and contact as placeholders (`legacy/site-v1/qr-tool.html:116-119`). Use neutral placeholders. |
| Logo and brand kit starter | Business name (may be a person's name) | Parameters only (name, style, colours), not raw SVG | Fixes the stored-XSS sink (`docs/audit/notes/03-internal-tools.md` §4 #5). Retention with the lead or client. |
| Review-request, review-response and WhatsApp templates | Placeholders only (`[Name]`) | Templates yes; filled messages no | Messages are sent from the owner's or client's own WhatsApp or email. |
| SEO/website audit (includes the old competitor snapshot) | A URL; page content in memory | Signals and score only (AF-20) | SSRF guard, size and time caps, robots.txt check. The legacy analyzer sends the owner's email in its User-Agent (`legacy/site-v1/netlify/functions/lib/website-analyzer.js:8`); use a contact URL instead (owner's choice). |

### 3n. Compliance centre, proposals and agreements, as built in the local Studio

Scope: **Later-P5** and **Later-P3**, built early in the local Studio (SQLite on `LP`, migration
`010_compliance_proposals.sql`). Sections 3c, 3d and 3i above are the Supabase design; this is what runs
today. Owner-only (`O`); every route needs a signed-in session. Details:
`apps/studio/docs/compliance-and-proposals.md`.

| Table or column | Holds | Retention | Notes |
|---|---|---|---|
| `consent_events` | Withdrawal and do-not-contact events: time, event (`marketing_withdrawn`, `do_not_contact`), channel, lead or client id, `subject_hash` (SHA-256 of the email, or of the phone digits), optional rights-request id | `RT-CON`. Not purged by Studio yet: the `consent_records` rule (48 months after consent, once the lead is gone) covers the evidence rows only. Open item for the owner. | Append-only: a trigger refuses updates. No plain contact values. |
| `dsr_requests` new columns | `channel` (web, email, WhatsApp, phone, in person, post, other), `verified_at`, `verification_method` (`reply_from_contact`, `code_to_contact`, `known_client`), `scrubbed_at` | `RT-DSR`: name, phone, email and message cleared 12 months after closure (`scrubbed_at` set); the rest deleted 36 months after closure | ID documents are never asked for or stored. |
| `dsr_actions` | Step log per rights request: time, action (`logged`, `status`, `verified`, `export`, `correct`, `erasure`, `withdraw`, `closed`, `reopened`), a summary with counts and record ids only, actor id | With the request (`RT-DSR`; deleted with it) | A trigger refuses updates. Corrections log field **names**, not old or new values. |
| `breaches` | Incident: title, description, detected and aware times, role (fiduciary or processor), client id, data categories, systems, number of people affected, CERT-In flag, the time each notice was sent (CERT-In, Board first report, Board detailed report, affected people, client), extension request time, cause, mitigation, remediation, lessons, status | `RT-BRE` (rule `breaches`: 60 months after closure) | No names or contact details of affected people; counts only. Free text must not contain personal data (the form says so). |
| `retention_runs` | Each dry run and purge: time, mode, counts per rule, total, actor id | Not purged by Studio; treat as part of the audit trail (`RT-AUD`) | A trigger refuses updates. Counts only, never record contents. |
| `reviews` | Quarterly ISMS §8 self-review: date, items ticked, backup restore test date, notes | Not purged (no personal data) | Notes must not contain personal data. |
| `proposals`, `proposal_versions` | Proposal number, client id, quote id, status and dates; each version's content as JSON (title, the client's problem in their words, scope, timeline, price snapshot in paise, not included, care plans, why A&A, next steps) | Accepted: with the client and project (`RT-PRJ`). Not accepted: 12 months after creation (rule `proposals`, `RT-QUO`; draft agreements go with them) | A version's content is locked by a trigger once it is marked sent; edits make a new version. The "problem" text may hold the contact's own words: keep it to the business need. |
| `agreements` | Agreement number, proposal id, client id, status, terms JSON, acceptance (typed name, date, method, time recorded), the accepted text snapshot and its SHA-256 | With the client and project (`RT-PRJ`); contract evidence | After acceptance the row cannot be updated or deleted (triggers). The typed name is personal data: it is shown on the agreement and print view only and never written to the audit log. |
| Setting `compliance.retention_months` | The owner's chosen months per retention rule (within each rule's minimum and maximum) | Kept | Defaults follow section 4; the owner confirms them. |

Erasure from a rights request deletes matching leads and clients with no money or project history. A client
with invoices, quotes, proposals, agreements or projects is restricted instead: contact details and notes are
cleared, the client is marked do-not-contact and its generated websites (specs, versions, photos) are deleted;
invoices stay under `RT-INV`. The retention purge never
deletes invoices or payments.

### 3o. Logo, QR codes and message templates, as built in the local Studio

Scope: the 3m utilities, built in the local Studio (SQLite on `LP`, migration `008_brand_qr_templates.sql`).
Owner-only (`O`); every route needs a signed-in session. Details: `apps/studio/docs/brand-qr-templates.md`.

| Table | Holds | Retention | Notes |
|---|---|---|---|
| `brand_kits` | Optional client id, business name, logo settings JSON (name, tagline, industry, layout, icon, fonts, colours), the SVG drawn by Studio from those settings (full colour and the square avatar), times | With the client (`RT-PRJ` once it is a project, otherwise with the lead or client); client id set to empty if the client is deleted | The SVG is generated by Studio code from the settings, never uploaded markup; text is escaped and drawn as outlines. Audit log: kit id only. |
| `qr_codes` | Optional client id and brand kit id, type, label, the fields typed (for example a UPI ID and payee name, a phone number, a vCard's name, phone, email and address, or a Wi-Fi network name and password), look options, the payload built from them, times | Kept until the owner deletes it; only the newest 200 are kept | Only saved when the owner clicks Save (the preview itself is built in the page). Fields may hold personal data and the Wi-Fi password: save only codes worth regenerating. Audit log: QR type only. |
| `message_templates` | Built-in and owner-written template text with `{{variables}}`, category, channel, marketing or service, audience, language, draft flag, archived time | Kept (no personal data in the built-in text) | Filled messages are never stored: values from the lead or client are put in on the page and the message is sent from the owner's own WhatsApp or email. Marketing templates are refused on WhatsApp for leads and clients without a recorded opt-in, marked do-not-contact or with marketing withdrawn. |

---

## 4. Retention schedule summary

All periods are **proposals for the owner to confirm**. "Floor" means the Rule 8(3) one-year minimum
(personal data, traffic data and processing logs kept at least one year from processing), which applies
from 13 May 2027 (`DPDP-RULES.md` §B6). Today, SPDI rule 5(4) (no longer than needed) and CERT-In (logs
180 days in India) apply. Each purge job runs with a dry-run mode, writes a run log with counts per table
(no values) to the audit log, and alerts on failure (`DPDP-RULES.md` §B6).

| Code | Data category | Proposed retention | Trigger for purge | Legal basis for keeping | Purge job | Scope |
|---|---|---|---|---|---|---|
| `RT-ENQ` | Enquiries and audit requests that did not become clients | 12 months after the person's last message to A&A. Marked inactive (hidden, no use) at 6 months. On withdrawal, erasure or "stop": stop use the same day, erase active copies within 7 days. | `last_inbound_at` + 12 months; or a verified request | Purpose (s.8(7)); floor from 13 May 2027 (hold copy only if the lawyer confirms, L-4) | `PJ-01` (the Netlify token stays on `LP`, because Netlify tokens appear to be account-wide, unverified) | Launch |
| `RT-MKT` | Marketing permission | Until withdrawn, or 24 months after the person's last inbound contact | Withdrawal event; `last_inbound_at` + 24 months | Consent (s.6) | `PJ-07` | Launch (record), Later (use) |
| `RT-CON` | Consent records and withdrawal events | As long as the data they cover exists, plus 3 years | Covered data erased + 3 years | Proof of notice and consent (s.6(10), `DPDP-RULES.md` §B2). The 3 years is a proposed dispute window, not a legal figure (L-4). | `PJ-07` | Launch (`N4`), Later-P5 (`SB1`) |
| `RT-DSR` | Rights and grievance requests | Plain contact details until closure + 12 months; then a hash-only skeleton (type, dates, outcome) until closure + 3 years | `closed_at` | Evidence of handling (ss.11-14); floor | `PJ-07` | Launch (`LP` register), Later-P5 |
| `RT-USR` | Studio user accounts and profiles | Account life. Disabled the same day a collaborator leaves; deleted 30 days later. Audit entries keep the UUID. | `offboarded_at` + 30 days | Security (Rule 6(1)(b)) | Manual admin action, logged | Later-P1 |
| `RT-SES` | Studio sessions | Access token 1 hour; session at most 12 hours; idle 30 minutes | Expiry | Security | Supabase Auth; app-enforced if the setting is paid | Later-P1 |
| `RT-LEAD` | Leads, notes, follow-ups, outreach log | 6 months after the later of creation or last outreach, if the lead never replied. A lead who replies becomes an enquiry or client. | Date rule; "not interested" moves to `RT-SUP` | Purpose (s.8(7)); floor | `PJ-03` | Later-P3 |
| `RT-LCACHE` | Cached Places content (name, address, phone, rating) | 30 days at most, then cleared and refreshed on view | `cached_at` + 30 days | Google terms limit storage (unverified); not a reason to keep | `PJ-03` (daily) | Later-P3 |
| `RT-FIND` | Local Studio lead-finder cache (`finder_searches`, `finder_results`, `finder_geocodes`) | 30 days, then deleted. Reused for 24 hours for the same query. | `searched_at` / `fetched_at` + 30 days | Convenience only | Studio, on each use of Find leads | Later-P3 (local Studio) |
| `RT-SUP` | Do-not-contact and skip lists | While the Lead Finder is in use; reviewed yearly | Lead Finder retired, or yearly review | Honouring an objection (L-2) | `PJ-03` | Later-P3 |
| `RT-CLI` | Client and contact records not needed for tax | 24 months after the later of the last project closing or the person's last inbound contact | Date rule; verified erasure request (tax fields kept under `RT-INV`) | Purpose; floor | `PJ-04` | Later-P3 |
| `RT-QUO` | Quotes not accepted | 12 months after issue | Issue date + 12 months | Purpose | `PJ-05` | Later-P3 |
| `RT-INV` | Invoices, tax fields (GSTIN, billing address), payment records, accepted-quote amounts | Placeholder: 8 years after the end of the financial year of the invoice. **CA to confirm** (CA-3). | End of FY + period | `LAW`: GST record-keeping (CGST Act s.36, as understood: 72 months from the due date of the annual return; not checked today) and income-tax books (s.44AA and Rule 6F, as understood; not checked today). Both only if they apply to A&A. DPDP s.8(7) allows keeping data a law requires. | `PJ-05` (yearly) | Later-P3 |
| `RT-PRJ` | Projects, tasks, approvals, timeline, accepted quotes, DPAs, handover records | 3 years after the project closes (end of the support window) | `closed_at` + 3 years | Contract evidence. 3 years is a proposed dispute window (lawyer to confirm the limitation period, L-10). | `PJ-06` | Later-P3 |
| `RT-SITE` | Local Studio site generator: site specs, saved versions, uploaded photos and logos (`sites`, `site_versions`, `<STUDIO_DATA_DIR>/sites/<id>/`) | The client relationship plus 1 year (support and updates to the catalogue), then deleted | End of the client relationship + 1 year; verified erasure request (deleted at once); client deleted (cascade) | Purpose (s.8(7)); the client holds its own copy in the handover zip | Manual "Delete website" in Studio; cascade on client delete | Later-P4 (local Studio) |
| `RT-FILE` | Client-provided files and working files | 90 days after handover, or after the Care Plan ends | Handover date + 90 days | Purpose | `PJ-06` | Later-P3 |
| `RT-LINK` | Portal links | Valid 14 days; row deleted 30 days after expiry or revocation | `expires_at` + 30 days | Security | `PJ-06` | Later-P3 |
| `RT-AUD` | Audit log | 2 years (minimum 1 year) | `occurred_at` + 2 years | `SEC`: Rule 6(1)(c), (e) and Rule 8(3) one year (`DPDP-RULES.md` §B4, §B6); CERT-In 180 days in India (§B14) | `PJ-08` | Later-P1 |
| `RT-SEC` | Our security events | 1 year | `occurred_at` + 1 year | Same as `RT-AUD`. Kept in `SB1` (India) to meet CERT-In once Supabase is live. | `PJ-08` | Launch (`N4`), Later-P1 (`SB1`) |
| `RT-RL` | Rate-limit counters (hashed IP) | 24 hours | Window end | Security | `PJ-02` (cleanup on write plus a daily job; Netlify scheduled functions on the free plan: unverified) | Launch |
| `RT-BRE` | Breach log | 5 years after closure (proposed; no legal minimum found) | `closed_at` + 5 years | Evidence for any Board inquiry; mitigation counts in penalties (s.33(2), `DPDP-RULES.md` §B13) | `PJ-08` | Launch (`LP`), Later-P5 |
| `RT-BKP` | Database backups (owner-run, encrypted) | Rolling 30 days | Age | Recovery (Rule 6(1)(d)) | `PJ-09` (manual on `LP`) | Later-P3 |
| `RT-EXP` | Ad-hoc exports (CSV) and downloaded files on the laptop | Deleted within 30 days of use | Export date + 30 days | None; convenience only | `PJ-10` (manual) | Later-P3 |
| `RT-MAN` | Gmail, WhatsApp, phone copies | Same period as the matching category above | Monthly check | As the matching category | `PJ-10` (manual monthly checklist) | Launch |
| `RT-MIN` | Data from someone who says, or turns out to be, under 18 | Quarantined at once; deleted after 14 days if no verifiable parental consent | Discovery + 14 days | None without parental consent (s.9) | Manual, logged | Launch |
| `RT-PROH` | Prohibited data received (section 5) | Deleted within 24 hours of discovery from every copy A&A controls; backups age out under `RT-BKP` | Discovery | None | Manual, logged | Launch |

Erasure reaches backups when they age out (30 days). The Privacy Notice must say so.

### 4.1 Purge jobs

| Job | What it purges | How it runs | Scope |
|---|---|---|---|
| `PJ-01` | Enquiries and audit requests (`RT-ENQ`), in `N3` and later `SB1` | Launch: monthly script the owner runs from `LP` with a Netlify token that never leaves `LP`. Later: scheduled job in `SB1` (pg_cron on the free plan: unverified). | Launch |
| `PJ-02` | Rate-limit counters (`RT-RL`) | Expired keys removed on each write, plus a daily cleanup | Launch |
| `PJ-03` | Leads, notes, follow-ups, Places cache, yearly review of do-not-contact and skip lists (`RT-LEAD`, `RT-LCACHE`, `RT-SUP`) | Scheduled job in `SB1`; cache expiry daily | Later-P3 |
| `PJ-04` | Clients, contacts, client-level timeline events (`RT-CLI`) | Scheduled job in `SB1`; tax fields skipped until `RT-INV` ends | Later-P3 |
| `PJ-05` | Unaccepted quotes (`RT-QUO`); invoices and payments after `RT-INV` | Scheduled job in `SB1`; invoices yearly after the FY rule | Later-P3 |
| `PJ-06` | Projects, tasks, approvals, files, portal links, DPA and handover records (`RT-PRJ`, `RT-FILE`, `RT-LINK`) | Scheduled job in `SB1` and `SB3` | Later-P3 |
| `PJ-07` | Consent records, marketing permissions, rights-request records (`RT-CON`, `RT-MKT`, `RT-DSR`) | Launch: manual from `LP` against `N4`. Later-P5: scheduled job in `SB1` | Launch, Later-P5 |
| `PJ-08` | Audit log, security events, breach log (`RT-AUD`, `RT-SEC`, `RT-BRE`) | Scheduled job under its own database role (the only role that may delete audit rows) | Later-P1 |
| `PJ-09` | Owner-run encrypted backups (`RT-BKP`) | Manual rotation on `LP` | Later-P3 |
| `PJ-10` | Gmail, WhatsApp, phone contacts, laptop exports and downloads (`RT-MAN`, `RT-EXP`) | Monthly manual checklist: a calendar reminder at launch, a Studio task later. The owner ticks each item; Studio records the date. | Launch |

---

## 5. Prohibited data

Scope: **Launch and later.** The brief forbids collecting Aadhaar, PAN, bank or card numbers anywhere and
says to stop and ask before any module needs them (`docs/BRIEF.md:127-129`).

### 5.1 Never collected

| Data | Examples | Why | Where it could still arrive | Automatic check |
|---|---|---|---|---|
| Aadhaar number | 12 digits | Brief ban | Form message, WhatsApp, email, uploaded files | 12-digit sequence passing the Verhoeff check in any free-text field |
| PAN | `ABCDE1234F` pattern | Brief ban | Same, plus Zomato/Swiggy onboarding requests | Five letters, four digits, one letter |
| Bank account number, IFSC | Account digits; `ABCD0123456` | Brief ban; financial data is sensitive under SPDI rule 3 | Payment discussions, invoices | IFSC pattern; long digit runs near "account" or "a/c" |
| Card numbers, CVV, UPI PIN | 13-19 digits | Brief ban; payments go through Razorpay hosted checkout | Payment discussions | 13-19 digits passing the Luhn check |
| Passwords and login details for any account | Domain registrar, hosting, Instagram, Google, email passwords | Sensitive under SPDI rule 3; agency clients often send them | WhatsApp, email, notes | Words such as "password", "pwd", "login" next to a value, in notes (warning, not block) |
| Health data | Symptoms, conditions, prescriptions | Sensitive under SPDI rule 3 | Clinic enquiries, booking notes | None reliable; template design avoids free-text health fields |
| Other government IDs | Passport, voter ID, driving licence | Not needed for any purpose | KYC-style requests | Patterns where reliable |
| Biometrics, sexual orientation, caste, religion | | Not needed; SPDI sensitive (biometrics) | Free text | None |
| Children's data | Anyone under 18 (Act s.2(f)) | A&A does not target children; processing needs verifiable parental consent (s.9) | Any form | Age declaration CF-09 |

**GSTIN caveat.** A GSTIN contains the holder's PAN (characters 3-12). Storing a client's GSTIN for a
GST invoice therefore stores a PAN indirectly. Proposed rule: store GSTIN only when the client asks for a
GST invoice, encrypt the field, never extract or display the PAN part on its own, never search by it.
Owner and CA to confirm (CA-4).

**Zomato/Swiggy and KYC.** The legacy onboarding checklist includes "Collect KYC documents (FSSAI, PAN,
GST, bank details, Aadhaar)" (`legacy/site-v1/projects.html:194`), and the service copy promises
"compliance document handling" (`legacy/site-v1/features.html:143`). Proposed rule: A&A never receives or
holds these documents. The client uploads them directly to the platform while A&A guides them. Owner
decision needed (O-6; `docs/AUDIT.md` §10 Q11).

### 5.2 What to do if prohibited data arrives

1. **Web forms:** the server scan rejects the submission before anything is stored and shows: "Please
   remove ID, PAN, bank or card numbers and try again. We never need them." Nothing is logged except a
   `form_rejected` security event with the reason code (no value).
2. **Anywhere else** (WhatsApp, email, notes, files): delete it from every copy A&A controls within
   24 hours (`RT-PROH`): the chat or email, any forwarded copy, Studio notes, files, local downloads.
   Do not forward it to anyone.
3. **Log it** as an audit event: `action=delete`, `reason_code=prohibited_data`, the data type and the
   source system. Never the value.
4. **Inform the sender** with a template: we have deleted it, we never need it, and how to share access
   safely instead (for example, invite A&A as a user on the registrar or Meta Business account rather
   than sending a password; and if a password was sent, change it now).
5. **Assess.** If the data was exposed beyond the intended channel (for example forwarded to the wrong
   person), treat it as a possible breach and open a breach log entry (3i).
6. **Backups** age out within 30 days (`RT-BKP`).

### 5.3 Children: age-gate wording and handling

**Proposed wording** (every A&A form, for owner and lawyer to confirm):
- Required, unticked checkbox: **"I am 18 or older."**
- Helper text under it: "Our services are for business owners and adults. If you are under 18, please
  ask a parent or guardian to contact us instead."
- Privacy Notice line: "We do not knowingly collect personal data from anyone under 18. If we learn that
  we have, we stop using it and delete it unless a parent or guardian gives verifiable consent."

Self-declaration may not be enough due diligence under Rule 10 (`DPDP-RULES.md` §C13). Confirming that a
person is not a child is an exempt purpose (Fourth Schedule Part B item 6).

**If a minor's data is received** (they say so, or it becomes clear):
1. Stop processing at once. Quarantine the record (restricted flag, owner-only).
2. Send one reply to the contact given, asking a parent or guardian to contact A&A. Nothing else.
3. If a parent or guardian makes contact, verify they are an identifiable adult using the Rule 10 options
   (`DPDP-RULES.md` §B9) and record the consent as a consent record with `channel` and the method used.
4. If no verifiable parental consent arrives within 14 days, erase the record (`RT-MIN`) and log the
   erasure (category only).
5. Never add a minor to marketing. No tracking or analytics on any page aimed at children.

---

## 6. Open questions

### Owner

| # | Question | Why it matters | Blocks |
|---|---|---|---|
| O-1 | **Where does real Studio data live before the first paying client?** Options: (a) Supabase free project in Mumbai used with synthetic data only, real enquiries stay in Netlify Forms and Gmail; (b) Supabase free with real data, accepting free-tier limits on backups and logs (unverified) and running your own encrypted dumps; (c) Supabase Pro: **PAID - needs owner approval**. Your brief's own example trigger is "move Supabase to Pro before any real personal data is stored" (`docs/BRIEF.md:14-15`). No Docker means the local Supabase stack cannot run today, and your separate PostgreSQL 17 on port 5433 will not be used. | Decides `SB1` scope and whether `RT-*` jobs run in Supabase or by hand. | Phase 1, Phase 3 |
| O-2 | Is the legacy site with its open functions live at https://aacreations.netlify.app, and do its Netlify Forms and Blobs stores hold real people's data? If yes: take the functions offline, export what is there, decide delete or migrate, and assess whether an incident report is needed. | `LEG` row; possible live exposure. | Now |
| O-3 | Confirm or change every proposed retention period in section 4 (especially 12 months for enquiries, 24 months for clients, 3 years for projects, 2 years for the audit log). | They go into the Privacy Notice and the purge jobs. | Phase 2 |
| O-4 | Netlify Forms email notifications: send the full submission to Gmail (simple, but Gmail becomes a store with no DPA and manual purging), or no content in email and check the Netlify dashboard? Also: WhatsApp Business app or personal WhatsApp; chat backup on or off; disappearing messages. | `GM`, `WA` rows and `PJ-10`. | Phase 2 |
| O-5 | Accept that at launch, security events and form data sit with Netlify (US), and that 180-day logs in India are not met until Supabase Mumbai is live? | CERT-In logs in India (`DPDP-RULES.md` §B14, §C11). | Phase 2 |
| O-6 | Zomato/Swiggy onboarding: keep it with the client uploading KYC documents directly (A&A never holds them), rework it, or drop it? | Prohibited data (section 5.1). | Phase 2 copy, Phase 3 |
| O-7 | Client portal: strictly read-only (approvals recorded by you from email or WhatsApp), or add an "approve" button? | AP-01, PL-01. | Phase 3 |
| O-8 | Will there be collaborators? Employees or freelancers? | Lawful basis for SU-02 (`LU-7i` or not), NDAs, offboarding. | Phase 1 |
| O-9 | Grievance Officer name (or role) and the 30-day response time. | Rule 9 contact block; SPDI rule 5(9) today. | Phase 2 |
| O-10 | Is the laptop disk encrypted? Windows 11 Home has "Device encryption" on some hardware, not full BitLocker management (unverified on this machine). Does any project folder sync to OneDrive or Google Drive? | `LP` holds exports, PDFs, backups and the local registers. | Phase 2 |

### Lawyer

| # | Question | Source |
|---|---|---|
| L-1 | Enquiry forms: consent (s.6) with a required checkbox, or legitimate use s.7(a) with consent only for marketing? Is a required checkbox still "unconditional" consent? | `DPDP-RULES.md` §C4 |
| L-2 | Lead Finder: does s.3(c)(ii) (data made public by the person) cover a sole proprietor's name, mobile and address taken from Google Places? If not, what basis covers cold outreach at all? Is a hashed do-not-contact list acceptable? | `DPDP-RULES.md` §C8 |
| L-3 | Cold calls, SMS and WhatsApp messages to leads: what do TRAI's commercial-communication rules (TCCCPR 2018 and amendments) require of a one-person agency? Not researched. | New |
| L-4 | Rule 8(3) one-year floor vs erasure on request: is a restricted hold store acceptable? Does the floor cover full personal data or only what the Seventh Schedule purposes need? Is 3 years a sensible period for keeping consent records? | `DPDP-RULES.md` §C5 |
| L-5 | CERT-In 180-day logs in Indian jurisdiction when free-tier hosts keep logs abroad and briefly. Does CERT-In bind A&A at all (legal form)? | `DPDP-RULES.md` §C9, §C11 |
| L-6 | Security logs and audit trails: which s.4 basis covers them (part of the original purpose, or a legal duty)? | New |
| L-7 | A&A's role on client work: processor, joint fiduciary or neither when A&A builds and hands over? Are vendor click-through DPAs (Netlify, Supabase, Cloudflare) a "valid contract" under s.8(2)? | `DPDP-RULES.md` §C6 |
| L-8 | Lawful basis for client contacts, site-generator inputs and collaborators' data. | `DPDP-RULES.md` §B3 |
| L-9 | Nominees: must A&A tell a nominee they were named? What proof of death or incapacity is reasonable? | Act s.14, Rule 14(4) |
| L-10 | Limitation period for contract disputes, to fix `RT-PRJ` and `RT-CON`. | New |
| L-11 | Is "I am 18 or older" enough for a business enquiry form? | `DPDP-RULES.md` §C13 |
| L-12 | Cross-border: is naming the US providers in the notice enough today, given no country is restricted under s.16? | `DPDP-RULES.md` §B10 |

### CA

| # | Question |
|---|---|
| CA-1 | Is A&A GST-registered, or will it be? If not, which GST fields (SAC, tax split, place of supply) are not needed? |
| CA-2 | Which recipient details must a tax invoice carry for a registered client and for an unregistered client (name, address, GSTIN, place of supply)? |
| CA-3 | How long must invoices, quotes, payment records and client billing details be kept under GST and income-tax rules for A&A's legal form? This replaces the 8-year placeholder in `RT-INV`. |
| CA-4 | Is storing a client's GSTIN (which embeds the PAN) acceptable under the "no PAN" rule, if it is encrypted and used only on GST invoices? |
| CA-5 | Foreign clients (export of services): any extra records to keep? |

---

## Appendix A. What the legacy site collects today

From notes 01-03. Paths relative to the repo root.

| Legacy collection point | Fields | Where it goes | Problem | Fate in the rebuild |
|---|---|---|---|---|
| Audit request form | `business-name` (required), `website-or-instagram` (`legacy/site-v1/contact.html:108-114`) | Netlify Forms; JS handler `legacy/site-v1/assets/main.js:13-31` | No way to reply; no notice, consent or age wording; success shown on failure; wrong email in the error alert (`legacy/site-v1/assets/main.js:29`) | Replaced by 3a and 3b |
| Privacy page | Claims "name, business name, phone number, email address" (`legacy/site-v1/privacy.html:106`); retention "a reasonable period" (`legacy/site-v1/privacy.html:124`) | n/a | Does not match what is collected; no periods, processors, withdrawal or grievance route | Rewritten from this map |
| Lead Finder | Place id, name, address, phone, website, rating, review count, score, signals (`legacy/site-v1/netlify/functions/find-leads.js:102-114`) | Netlify Blobs `aa-leads`, readable by anyone through `leads-store`; CSV to the device; full lead JSON in `sessionStorage` (`legacy/site-v1/leads-tool.html:478`) | Kept forever; Google storage terms; no auth | Replaced by 3f |
| Invoices | Client name, phone, email, line items, notes (`legacy/site-v1/netlify/functions/invoices.js:124-142`) | Netlify Blobs `aa-invoices`, readable and deletable by anyone | No auth, no retention, XSS sink, quotes share the invoice series | Replaced by 3g |
| Projects | Client, contact (free text), notes, checklist (`legacy/site-v1/netlify/functions/projects.js:56-70`); KYC checklist step (`legacy/site-v1/projects.html:194`) | Netlify Blobs `aa-projects`, readable by anyone | No auth; mass assignment; KYC step conflicts with the brief | Replaced by 3g; KYC step rewritten |
| Site Builder | Client phone, WhatsApp, email, address, testimonial authors (`legacy/site-v1/site-builder.html:330-358`) | Not stored; generated sites include a Netlify form for name, phone and message with no notice or consent (`legacy/site-v1/netlify/functions/lib/components.js:199-206`) | Processor-side collection with no notice | Replaced by 3l |
| Logo library | Business name, raw SVG | Netlify Blobs `aa-logos` | Stored XSS | 3m |
| QR tool | Typed in the page only (`legacy/site-v1/qr-tool.html:116-119`) | Not stored; loads a third-party script | Placeholders show the owner's own details | 3m |
| Every public page | Visitor IP, user agent, referrer to Google Fonts and cdnjs (`docs/audit/notes/01-public-pages.md` §5) | Google, Cloudflare | Undisclosed third-party requests | Self-hosted; no third-party requests on page load |

Placeholders checked: the old placeholders `hello@aacreations.com` and `+91 XXXXX XXXXX` were not found
(`docs/audit/notes/02-pricing-legal.md` §8 P10). Internal input hints use `+91 98765 43210`
(`legacy/site-v1/invoices.html:122`, `legacy/site-v1/site-builder.html:129-130`) and `client@example.com`
(`legacy/site-v1/invoices.html:123`). Do not reuse the phone number.

---

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-22 | First draft for owner review. |
| 0.1 | 2026-12-08 | Added the local Studio lead finder (OpenStreetMap and optional Google Places) and website audit tables (3f, system `OSM`, `RT-FIND`). |
| 0.1 | 2026-12-08 | Added 3n: the local Studio compliance centre (consent events, rights-request steps, breach log, retention runs, quarterly reviews) and proposals and agreements, with the `compliance.retention_months` setting. |
| 0.1 | 2026-12-12 | Added the local Studio site generator (3l "as built" note, `RT-SITE`): specs, 20 versions and metadata-stripped photos under the Studio data folder. |
| 0.1 | 2026-12-12 | A restricted erasure (client kept for tax) now also deletes the client's generated websites; photo folders go right after any erasure, client delete or retention purge. |
| 0.1 | 2026-12-12 | Added 3o: the local Studio brand kits, saved QR codes and message templates (migration 008). |
| 0.1 | 2026-12-14 | Added `TS` (Tailscale) for optional remote access to the laptop Studio from the owner's own devices, and what the phone keeps (`PH`). Studio data stays on the laptop. |
