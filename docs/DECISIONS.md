# Decisions log

Date: 2026-12-04. The owner asked me to settle the pricing conflicts myself ("use your fixes") and
to list every decision here. Each one is a one-line change in `content/pricing.json` or
`content/business.json` if you disagree. Codes I1–I33 refer to `docs/AUDIT.md` §6.

## Scope (owner, 2026-12-04)

- **S-1** Build a sell-ready kit now: the public site, the industry pages (jewellers, clinics,
  shops), three demo client sites with a WhatsApp catalogue, the client-site generator and a
  complete **Studio** dashboard (leads, CRM, quotes, invoices, projects, logo, QR, templates,
  website audit, business profile with Udyam/GST, compliance, backups).
- **S-2** Studio runs **locally** on the owner's PC (bound to 127.0.0.1) with its own SQLite
  database file. Reason: the brief's cost rule says Studio is built and tested locally and that
  Supabase must be on Pro before real personal data is stored. Moving Studio online later means
  porting the same tables to Supabase (see `docs/ARCHITECTURE.md`, "Going online").
- **S-3** Everything uses personal A&A accounts only: git identity
  `aacreations114119201@gmail.com`, GitHub `AMEY-crypto4/A-A-Creations`. No Diacrown or company
  account, data or code is used anywhere in this repo.

## Pricing (P-codes)

| Code | Audit item | Decision |
|---|---|---|
| P-1 | I1 | Extra Revision Round is published at ₹1,499 per round (workbook + internal list agree). |
| P-2 | I2 | AI Search Visibility is an add-on (₹3,999) for Starter and Growth and included in Custom (matches the workbook's Feature Comparison). The "standard, not an upsell" claim is gone. Basic business schema is standard on every build. Copy never promises AI recommendations. |
| P-3 | I3 | Custom ("From ₹34,999") includes **one** major system: online payments, appointment booking or a large catalogue. More systems are priced with the add-ons. Online Payments is an add-on for Growth. |
| P-4 | I4 | Custom page count stays "12+" (scoped in the quote). |
| P-5 | I5 | Growth is "Up to 6 pages". The generator follows the data file. |
| P-6 | I6, I31 | The audit form collects name, phone or email, business name, website/Instagram and a message. Promise: "We reply within one working day" (Mon–Sat, 10am–7pm IST). |
| P-7 | I7 | The Privacy Notice is written from `docs/DATA-MAP.md` and the real form fields. |
| P-8 | I8 | "SEO foundations" (titles, descriptions, sitemap, business schema) are standard on every build. "Basic SEO Setup" (₹2,999: keywords, per-page optimisation, Search Console) is included in Growth and Custom. |
| P-9 | I9 | Basic SEO Setup is sold as an add-on for Starter only. |
| P-10 | I10, I27 | The WhatsApp click-to-chat button is standard on every site. "WhatsApp Business Setup" (₹1,999) is the in-app profile, quick replies and catalogue on the client's phone. One description. |
| P-11 | I11 | Google Business Profile setup is included in Growth and Custom; ₹1,999 for Starter or on its own. "Sync" is reworded to "setup and consistency check"; Google controls verification. |
| P-12 | I12, I13 | Ownership: "You own the code and content we make for you once paid in full. Third-party assets stay under their own licences." Same words on Home, FAQ and Terms. |
| P-13 | I14 | "Revisions until it's right" becomes "Review rounds built in". |
| P-14 | I15 | "Prices exclude GST. If GST applies, it is shown as a separate line." Controlled by `legal.gstRegistered` in `content/business.json` (currently `false`). Confirm with your CA. |
| P-15 | I16 | "Not included" list is explicit (domain, third-party subscriptions, stock photos, ad budget) and no longer says "all available as add-ons". |
| P-16 | I17 | Delivery times: Starter 5–7 days, Growth 10–14 days, Custom 3–4 weeks. Headline copy says "Starter sites launch in 5–7 days" instead of "launch in days". |
| P-17 | I18 | Custom is shown as "From ₹34,999". JSON-LD `priceRange` is "₹₹". |
| P-18 | I19, I25 | One merged add-on list with one public name per item (in `pricing.json`). |
| P-19 | I20 | Every price has a unit: one-time, per month, per page, per round or per language. |
| P-20 | I21 | Social Media Activation is ₹1,999, like the other setup services. |
| P-21 | I22, I23 | One Care Plan (₹799/month: hosting management, backups, uptime checks, up to 30 minutes of edits) and one Growth Plan (₹2,499/month). |
| P-22 | I24 | "We can help fill the gaps with paid add-ons (copywriting, logo)". |
| P-23 | I26 | Public names win: Starter, Growth, Custom. |
| P-24 | I28 | Online Payments is offered for Growth and Custom, not Starter (workbook says "-" for Starter). |
| P-25 | I29 | Custom is "scoped after a free audit call". |
| P-26 | I32 | "Most picked" is removed. Growth carries "Recommended" (an opinion, not a sales claim). |
| P-27 | Q4 | One USD rate: ₹88 per US$1 (`usd.inrPerUsd`). All USD figures are generated from it. |
| P-28 | I33, §5.3 | Unsourced statistics are removed: "60% of local searches", "8+ seconds", "under 2.5 seconds", "₹80,000–₹3,00,000". The marketing bank's GBP post 4 uses the same unsourced range; do not post it. |
| P-29 | new | **WhatsApp Catalogue** add-on, ₹4,999 (4 hours at the workbook rate: 76% margin): up to 50 items with an enquiry basket. Extra 50 items ₹1,999. Included in Custom. |
| P-30 | new | Industry bundles, each a little cheaper than the parts: Jeweller Showcase ₹22,999 (Growth + catalogue), Clinic Care ₹20,999 (Growth + directory listing), Shop Starter ₹12,999 (Starter + catalogue + Google Business Profile). |
| P-31 | Q11 | Zomato/Swiggy and directory onboarding are kept, but A&A never collects licence, PAN, Aadhaar or bank documents. The client uploads them straight to each platform. The old "collect KYC documents" checklist step is reworded. |

## Owner items still open (marked `TODO(real-content)` in code)

1. Registered business name and Udyam number (`content/business.json` → `legal`). Fill them in
   Studio → Business profile.
2. Whether Mumbai is the base city to publish (`location.city`).
3. GST registration status (`legal.gstRegistered`, `legal.gstin`).
4. The public domain (`site.url`); today `https://aacreations.netlify.app`.
5. Whether "Amey Parab" may be published as Grievance Officer and on the About page.
6. Real work to show (the Work page launches as an honest "be our first case study" state).
