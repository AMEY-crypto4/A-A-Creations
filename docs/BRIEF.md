# Project brief (owner's instructions, verbatim)

This is Amey's original brief for the A&A Creations rebuild. It is the reference for every phase.
Where a later decision record (docs/ARCHITECTURE.md) changes something, the decision record says so
and gives the reason.

---

## Cost constraint

COST CONSTRAINT: Everything must run on free tiers (Netlify free, Supabase free, free Places
quota) until my first paying client. Build and test Studio locally first and deploy only the
public site. Use Netlify Forms plus a server-side function for contact forms at launch. Do not
add any paid service, and ask me before suggesting one. Document the exact upgrade trigger for
each service (for example, "move Supabase to Pro before any real personal data is stored").

---

## Main brief

You are building the complete digital foundation for A&A Creations: a web design agency for small
and mid-size Indian businesses, run by one developer (me, Amey) who must be able to take ANY
client request (a website, booking system, store, lead tool, dashboard) and deliver it quickly,
securely and professionally.

There are two deliverables, in one repo:
  A) The public website: the best possible agency site in this category.
  B) "Studio": my private internal platform and reusable module library that I use to
     win, build, deliver and manage client work.

The existing site (8 static pages plus assets/) is in this folder. Read ALL of it first, then
report what exists, what is placeholder, and what is missing. Treat it as the content and pricing
source of truth (packages, add-ons, FAQ, terms, privacy). Reuse the content and rebuild the
implementation properly. Do not throw away working content.

======================================================================
0. NON-NEGOTIABLE RULES
======================================================================
- Never invent facts. No fake clients, testimonials, case studies, statistics, logos, awards, or
  "trusted by". If a real item does not exist yet, build an honest "coming soon / be our first
  case study" state. Mark every placeholder visibly in code with TODO(real-content).
- Never put secrets in code or git. Use environment variables, a committed .env.example, and a
  .gitignore. If you see a secret in the repo, stop and tell me.
- Do not claim the site is "DPDP compliant" or "fully secure" in any copy. Compliance depends on
  my legal setup and operations. Build the technical and process controls, document them in
  COMPLIANCE.md, and list what a lawyer or CA still has to confirm.
- Contact details: email aacreations114119201@gmail.com, phone/WhatsApp +91 8454 021 541.
  Remove every old placeholder (hello@aacreations.com, +91 XXXXX XXXXX).
- Work in small, clearly named commits. Do not touch anything outside this repo.

======================================================================
1. ARCHITECTURE (propose, justify, then proceed)
======================================================================
Before building, write docs/ARCHITECTURE.md with a short decision record and wait for my OK.
Default recommendation (change it only with a stated reason):
- Monorepo:
    /apps/site      public marketing site
    /apps/studio    private internal platform (auth required for every route)
    /packages/modules   reusable client-delivery modules (see section 4)
    /packages/ui        shared design tokens and components
    /templates          vertical starter templates (restaurant, salon/clinic, home services,
                        retail, professional services, education)
    /functions          server-side code (Netlify Functions)
    /docs
- Public site: Astro + TypeScript (static-first, very fast, component-based, content in
  Markdown/JSON so I can edit copy without touching layout). If you recommend something else,
  justify it for speed, SEO and ease of later edits by one developer.
- Studio: Vite + React + TypeScript.
- Backend: Supabase (Postgres, Auth with MFA, Row Level Security, Storage), region India
  (ap-south-1 Mumbai) if available. Netlify Functions for server-side logic. Netlify hosting.
- Payments: Razorpay (hosted checkout / payment links only). We never see or store card data.
- Why this stack: I already know React, Node, Postgres, Supabase and Netlify. Keep it boring and
  maintainable. No exotic dependencies. Pin versions.
- Everything configurable from one place: design tokens in CSS variables / a tokens file, all
  business data (packages, add-ons, prices, FAQ, nav, contact details) in a single data file or
  CMS-style JSON. Changing a price or a colour must be a one-line edit.

======================================================================
2. THE PUBLIC WEBSITE (deliverable A)
======================================================================
Goal: a premium, memorable, conversion-focused agency site that clearly beats the typical
Indian agency template site. Target audience: small business owners in Mumbai and across India
who have an outdated or no website, and who find it through Google, WhatsApp and referrals.

Design:
- A real art direction, not a template. Distinctive type pairing (self-hosted fonts, see
  privacy below), a 2-3 colour brand palette with tasteful gradients, a strong grid, generous
  whitespace, confident large headlines. Write the direction in docs/DESIGN.md first.
- A hero built around one clear idea: "we rebuild the websites you outgrew". The before/after
  slider concept is good; make it polished, keyboard-accessible and touch-friendly.
- Motion that has a purpose: scroll reveals, hover states, a smooth hero entrance, an animated
  pricing comparison. Respect prefers-reduced-motion. Keep Core Web Vitals green.
- Pages: Home, Services/Features, Pricing (the centrepiece: 3 packages, comparison table, add-ons,
  INR/USD toggle, a small "build your quote" estimator that outputs a request, not a binding
  price), Work (honest empty state until real projects exist), FAQ, Contact, About, Terms,
  Privacy Notice, Cookie Policy, Grievance Redressal. Add a free "website audit request" flow.
- Mobile first. Test 360, 768, 1280. No horizontal scroll, 44px tap targets, WCAG 2.2 AA contrast,
  visible focus, full keyboard use, screen-reader labels. English now; structure content so Hindi
  and Marathi can be added later.
- SEO: unique titles/meta, Open Graph, Organization/LocalBusiness and FAQ JSON-LD, sitemap.xml,
  robots.txt, clean URLs, descriptive alt text, fast LCP.
- Floating WhatsApp button (wa.me/918454021541 with a prefilled message).
- Forms (contact, audit request) post to a server-side function, never straight to a third party
  from the browser. Fields only: name, phone or email, business name, website/Instagram URL,
  message. Nothing else.

======================================================================
3. SECURITY (applies to everything)
======================================================================
Treat this as a system that will hold real people's personal data.
Transport and headers (netlify.toml):
- HTTPS only, HSTS, strict Content-Security-Policy (no unsafe-inline where avoidable), X-Content-Type-Options,
  Referrer-Policy, Permissions-Policy, frame-ancestors none, COOP/CORP where suitable.
- Self-host fonts, scripts and images. No third-party trackers or CDNs that leak visitor IPs.
  If any external script is unavoidable, use Subresource Integrity and list it in COMPLIANCE.md.
Application:
- Validate and sanitise every input on the server (schema validation, length limits, type
  checks). Escape all output. Parameterised queries only.
- Spam and abuse: honeypot, rate limiting per IP, and a privacy-friendly CAPTCHA (e.g. Cloudflare
  Turnstile) with a documented fallback.
- Secrets only in env vars. Server-side code uses least-privilege keys. The Supabase service-role
  key never reaches the browser.
- Dependencies pinned, npm audit clean or documented, Dependabot/Renovate config added.
Data layer:
- Row Level Security ON for every table, default-deny, written policies, and automated tests that
  prove one user or client cannot read another's rows.
- Encrypt at rest (managed) and in transit. Field-level encryption for anything sensitive that we
  must store. Do not collect Aadhaar, PAN, bank or card numbers anywhere. If a future module
  needs them, stop and ask me.
- Append-only audit log for access to personal data and for admin actions.
- Backups with a tested restore procedure, documented.
Auth for Studio:
- Real authentication (Supabase Auth), MFA (TOTP) mandatory, short sessions, role-based access
  (owner, collaborator, read-only). No shared passcodes. No client-side-only gating. Every
  Studio API route checks auth server-side.
Operations:
- docs/INCIDENT-RESPONSE.md: how I detect, contain, assess and notify in case of a personal-data
  breach (including the DPDP notification duties), with ready-to-use templates.
- Logging that never contains personal data in plain text. Error monitoring configured without
  sending personal data.

======================================================================
4. DPDP ACT COMPLIANCE BY DESIGN
======================================================================
Implement the controls for India's Digital Personal Data Protection Act, 2023 and the DPDP Rules
(check the current rules and commencement dates via web search and cite them in COMPLIANCE.md;
do not rely on memory). Build, do not just document:
- Notice at collection: a plain-language privacy notice shown at every point where personal
  data is collected: what we collect, why (purpose), how long we keep it, who we share it with,
  how to withdraw consent, how to complain.
- Consent: a separate, unticked, specific consent checkbox on each form, linked to the notice.
  Withdrawal must be as easy as giving it. Store a consent record per submission (timestamp,
  notice version, purpose, channel, hashed identifier). Never bundle marketing consent with
  service consent.
- Purpose limitation and data minimisation: collect only what each purpose needs. A data map
  (docs/DATA-MAP.md) lists every field, why it exists, where it is stored, who can see it, and
  its retention period.
- Retention and erasure: configurable retention periods (default proposals in the doc, which I
  will confirm) and an automatic purge job. A data-subject request workflow in Studio: access,
  correction, erasure, withdrawal of consent, and nomination, each with a due date and a log.
- Grievance Officer page and a working contact route, with response timelines stated.
- Children: do not target children. Add an age gate wording to forms and describe our handling if
  a minor's data is received (verifiable parental consent is required).
- Processor role: when A&A builds a site or tool that collects data for a CLIENT, the client is
  the Data Fiduciary and A&A is a Data Processor. Generate in Studio: a Data Processing
  Agreement template, a client "DPDP handover pack" (privacy notice and consent text for their
  site, data map, retention suggestions, breach contacts), and a checklist I run before every
  launch. Store these as editable templates.
- Cookies/analytics: no non-essential cookies by default. If analytics is used, privacy-first
  and cookieless, or behind a consent banner that really blocks scripts until accepted.
- Cross-border: record where data is stored; prefer India region; document any transfer.
- Produce COMPLIANCE.md with a control-by-control mapping (requirement, how it is implemented,
  where in the code, what I must do operationally) and a short "needs legal review" list.
  Say clearly that this is engineering work, not legal advice.

======================================================================
5. STUDIO: INTERNAL PLATFORM AND MODULE LIBRARY (deliverable B)
======================================================================
Goal: when a client asks for something, I should be able to compose it from tested modules in
hours or days, not rebuild from scratch.

Studio app (behind auth, light VS Code-style theme, file-tab navigation, a few colours used
evenly; this is my working tool so clarity beats flash):
1. Leads: Google Places API lead finder (multi-category, location, 0-100 "outdated website"
   score, no-website flag, suggested platforms such as Zomato/Swiggy/Practo/Justdial),
   save to database, status pipeline, notes, follow-up reminders. Respect robots.txt and
   store only business information, not private individuals' data.
2. CRM and pipeline: Lead -> Audit sent -> Quoted -> Deposit paid -> In progress -> Review ->
   Delivered -> Fully paid / Lost. Activity timeline per client.
3. Quotes, proposals, invoices: INR first, GST-ready fields (GSTIN optional, HSN/SAC, tax
   toggles), 50/50 deposit flow, PDF export, numbering AA-Q-0001 / AA-INV-0001, payment status.
4. Projects and client portal: tasks, milestones, files, approvals, a read-only client view via
   a secure magic link, per-project handover checklist.
5. Site generator: config-driven. From a form (business name, category, services, colours,
   contact, hours, languages) it scaffolds a client site from /templates using the same module
   library. Output is a clean repo or zip the client can own.
6. Compliance centre: consent records, data-subject requests, retention jobs, DPA and handover
   pack generator, breach log.
7. Utilities: SEO/website audit, QR generator, logo and brand kit starter, review-request
   templates, WhatsApp message templates, competitor snapshot.
8. Settings: roles, MFA, audit log viewer, backups status.

Reusable modules in /packages/modules (each with README, config schema, tests, security notes,
and a DPDP note listing what personal data it touches):
- contact-and-lead-form (with consent capture) · booking/appointments · online payments via
  Razorpay · catalog/menu · WhatsApp click-to-chat and catalog · reviews display · gallery ·
  multi-language · cookie/consent manager · SEO and schema helpers · analytics (privacy-first) ·
  auth for client portals · file upload with virus-scan hook and size/type limits ·
  admin dashboard kit · email/notification sender.
Document how to add a new module and a new vertical template.

======================================================================
6. PROCESS AND ACCEPTANCE
======================================================================
Work in phases and stop for my OK at the end of each:
  Phase 0  Read everything, write the audit, ARCHITECTURE.md, DESIGN.md, DATA-MAP.md draft.
  Phase 1  Foundation: monorepo, tokens, shared UI, CI, security headers, env handling,
           Supabase schema with RLS and tests, auth with MFA.
  Phase 2  Public site, forms, consent and notices, SEO. Deploy preview.
  Phase 3  Studio core: leads, CRM, quotes/invoices, projects.
  Phase 4  Module library, site generator, two starter templates.
  Phase 5  Compliance centre, DPA and handover pack, incident docs, final hardening pass.
Before reporting any phase done you must verify, not assume:
- Run the tests. Run RLS tests that try to read across users and fail the build if any succeed.
- Open every page in a headless browser (Playwright is installed) at 360 and 1280 widths,
  capture screenshots, fix overflow, overlap, unreadable text, console errors, dead links.
- Check security headers on the deployed preview, check forms end to end (including consent
  record written, spam blocked, erasure works).
- Run an accessibility check and a Lighthouse check; report scores honestly.
Final report format: what was built, how to run and edit it, what I must supply (Supabase and
Netlify projects, Razorpay keys, Places API key, domain, grievance officer name, registered
business details, real content), what could not be verified, and the legal review list.
Write README.md and docs so that I, a single developer, can change colours, copy, prices, modules
and templates later without breaking security or compliance.
