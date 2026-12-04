# 02: Pricing, FAQ and legal content audit (legacy site v1)

Date: 2026-11-22. Phase 0 working note. This is engineering work, not legal or tax advice.

All file paths are relative to `legacy/site-v1/` unless they start with `docs/`.
Line numbers are from the files as copied on 2026-08-19.

Files read in full: `pricing.html`, `faq.html`, `privacy.html`, `terms.html`,
`netlify/functions/lib/pricing-data.js`.
Files searched for prices, package names, delivery times and payment terms: `index.html`,
`features.html`, `contact.html`, `invoices.html`, `site-builder.html`. To confirm some findings I
also read parts of `assets/main.js` (currency toggle), `netlify/functions/invoices.js` and
`netlify/functions/lib/build-engine.js`.

HTML entities are decoded in quotes below (`&#8377;` is ₹, `&ndash;` is –, `&mdash;` is —).

---

## 0. Security finding: read this first

| # | Finding | Where | Why it matters |
|---|---|---|---|
| S1 | **A hardcoded shared passcode sits in client-side JavaScript in all 9 internal tools.** The same string is in every file. It is not repeated in this note. | `invoices.html:183`, `site-builder.html:183`, `leads-tool.html:168`, `projects.html:124`, `internal-dashboard.html:101`, `qr-tool.html:80`, `logo-generator.html:99`, `competitor-snapshot.html:72`, `review-templates.html:90` | Anyone who opens "view source" can read it. The gate only sets `sessionStorage.aa_gate_passed = '1'` (`invoices.html:189`, `:195`), so a visitor can also skip it from the browser console. Treat the passcode as exposed. Retire it and never reuse it. The brief bans shared passcodes and client-side-only gating (`docs/BRIEF.md:133-135`). |
| S2 | **The invoices API has no server-side auth check.** GET returns every invoice (client name, phone, email, amounts). POST creates invoices. DELETE removes them by id. | `netlify/functions/invoices.js:48-166` (no auth code anywhere in the file) | If this site is deployed, anyone who knows the URL `/.netlify/functions/invoices` can read and delete client records. Deployment status: unverified. |
| S3 | `robots.txt` lists every internal tool URL. | `robots.txt:3-11` | This tells anyone where the internal tools are. It is minor next to S1 and S2. |

I searched all of `legacy/site-v1/` for Google API key, Razorpay and Stripe key formats and found
none. That was a pattern search, not a full secret scan.

---

## 1. Packages

Main source: `pricing.html:113-160` (package cards) and `pricing.html:170-181` (comparison table).
Shown as a matrix so each package's values can be read down one column.

| Field | Starter | Growth | Custom | Source |
|---|---|---|---|---|
| Public name | Starter | Growth | Custom | `pricing.html:115`, `:131`, `:146` |
| Name in `pricing-data.js` | "Starter Package" | "Growth Package" | "Custom Package (base)" | `pricing-data.js:7-9` |
| Key in `pricing-data.js` | `starter` | `growth` | `custom` | `pricing-data.js:7-9` |
| Tagline | One-page relaunch | Multi-page business site | Bookings, payments, catalogs | `pricing.html:116`, `:132`, `:147` |
| Badge | none | "Most picked" | none | `pricing.html:130` |
| INR price | ₹7,999 | ₹19,999 | From ₹34,999 | `pricing.html:117`, `:133`, `:148` |
| USD price (hard-coded) | $96 | $240 | From $420 | `pricing.html:117`, `:133`, `:148` |
| Price in `pricing-data.js` | 7999 | 19999 | 34999 (fixed, no "from") | `pricing-data.js:7-9` |
| Price note | "one-time · delivered in 5–7 days" | "one-time · delivered in 10–14 days" | "scoped after a free audit call" | `pricing.html:118`, `:134`, `:149` |
| Page count | 1 | Up to 6 | 12+ | `pricing.html:174` |
| Delivery time | 5–7 days | 10–14 days | 3–4 weeks | `pricing.html:176` |
| Revision rounds | 1 | 3 | 5 | `pricing.html:175` |
| Free post-launch support | 7 days | 30 days | 60 days | `pricing.html:177` |
| AI/GEO visibility | Add-on | Add-on | Included (✓) | `pricing.html:178` |
| Full source code ownership | ✓ | ✓ | ✓ | `pricing.html:179` |
| Hosting / domain | "Free domain connection help" | not stated on card | not stated on card | `pricing.html:123` |
| Button | "Start here" → contact | "Start here" → contact | "Book a call" → contact | `pricing.html:127`, `:143`, `:158` |

### 1.1 Card bullets, exact wording

| Starter (`pricing.html:120-125`) | Growth (`pricing.html:136-141`) | Custom (`pricing.html:151-156`) |
|---|---|---|
| Modern, mobile-first single page | Up to 6 pages (services, about, reviews) | Everything in Growth |
| Contact form + click-to-call | Booking/quote request form | Online payments / e-commerce |
| Google Maps + business hours | Basic SEO setup + Google Business sync | Appointment scheduling system |
| Free domain connection help | Photo gallery / portfolio section | Multi-location support |
| 1 round of revisions | 3 rounds of revisions | 5 rounds of revisions |
| 7-day post-launch support | 30 days of free support after launch | 60 days of free support after launch |

### 1.2 Extra comparison rows on the Features page (`features.html:179-191`)

These rows are not in the pricing page table.

| Row | Starter | Growth | Custom | Line |
|---|---|---|---|---|
| Mobile-first design | ✓ | ✓ | ✓ | `features.html:182` |
| Contact form + click-to-call | ✓ | ✓ | ✓ | `features.html:183` |
| Photo gallery | — | ✓ | ✓ | `features.html:184` |
| Booking / quote request form | — | ✓ | ✓ | `features.html:185` |
| Basic SEO setup | — | ✓ | ✓ | `features.html:186` |
| AI/GEO search visibility | Add-on | Add-on | ✓ | `features.html:187` |
| Online payments / e-commerce | — | Add-on | Add-on | `features.html:188` |

The Features table has no delivery-time row.

### 1.3 Home page teaser (`index.html:197-223`)

This is a shorter copy of the same cards: Starter bullets "Mobile-first single page / Contact form +
click-to-call / 1 revision round" (`:203`); Growth "Up to 6 pages / SEO + Google Business sync /
3 revision rounds" (`:212`); Custom "Everything in Growth / Payments / booking system / 5 revision
rounds" (`:220`). Notes: "one-time · 5–7 days" (`:202`), "one-time · 10–14 days" (`:211`),
"scoped after a free audit" (`:219`). There is no currency toggle; `:224` links to the pricing page.

### 1.4 Support, maintenance, hosting and domain terms (all packages)

| Topic | Legacy wording (short) | Source |
|---|---|---|
| Support window scope | Covers "bug fixes and minor tweaks to what was delivered". Excludes new features, new pages and content changes beyond minor text/image swaps. | `terms.html:134` |
| After the window | "paid Care Plan or per-request billing". No per-request rate is published. | `terms.html:134`, `faq.html:110` |
| Domain | "set up and connect a domain at no extra charge" | `faq.html:114` |
| Domain registration cost | Not included by default | `terms.html:131` |
| Hosting | "billed at cost (typically low...)" or managed under a Care Plan | `faq.html:114` |
| Hosting cost | Not included by default | `terms.html:131` |
| Care Plan | ₹799/mo: "Hosting, backups, uptime checks, small edits" | `pricing.html:199` |

---

## 2. Add-ons

Units: "one-time" means no period is shown and nothing says it recurs. `pricing-data.js` has **no
unit field**. It stores a bare number for every item, monthly plans included.

### 2.1 Popular add-ons: `pricing.html:189-201`
Condition: "Stack any of these onto a Starter or Growth build." (`pricing.html:191`)

| # | Name (exact, pricing.html) | INR | USD | Unit | Description (exact) | pricing.html | pricing-data.js |
|---|---|---|---|---|---|---|---|
| A1 | WhatsApp Business Setup | ₹1,999 | $24 | one-time | Click-to-chat button + product/service catalog in-chat | `:194` | `:13` `whatsapp` "WhatsApp Business Setup" 1999 |
| A2 | Basic SEO Setup | ₹2,999 | $36 | one-time | Keywords, meta tags, sitemap, search console | `:195` | `:19` `seo` "Basic SEO Setup" 2999 |
| A3 | AI/GEO Visibility | ₹3,999 | $48 | one-time | Structured data so AI assistants recommend you | `:196` | `:21` `ai-geo` "AI/GEO Visibility Package" 3999 |
| A4 | Booking System | ₹4,999 | $60 | one-time | Online scheduling with calendar sync | `:197` | `:22` `booking` "Booking/Appointment System" 4999 |
| A5 | Online Payments | ₹7,999 | $96 | one-time | Cart + checkout, up to 20 products | `:198` | `:23` `payments` "Online Payments (up to 20 products)" 7999 |
| A6 | Care Plan | ₹799/mo | $10/mo | per month | Hosting, backups, uptime checks, small edits | `:199` | `:25` `care-plan` "Monthly Care Plan" 799 |

### 2.2 "Also available" (plain text, no USD): `pricing.html:201`
Exact text: "Also available: extra pages (₹1,999), copywriting per page (₹1,499), logo design (₹3,999),
rush delivery (₹4,999), additional language (₹3,999). Ask for the full list →"

| # | Name (exact) | INR | Unit | Notes | pricing-data.js |
|---|---|---|---|---|---|
| A7 | extra pages | ₹1,999 | per page (implied, not stated) | | `:14` `extra-page` "Extra Page" 1999 |
| A8 | copywriting per page | ₹1,499 | per page | | `:15` `copywriting` "Copywriting (per page)" 1499 |
| A9 | logo design | ₹3,999 | one-time | Possibly the same product as A17; unknown | `:16` `logo` "Custom Logo Design" 3999 |
| A10 | rush delivery | ₹4,999 | one-time | The speed-up is not defined anywhere | `:18` `rush` "Rush Delivery" 4999 |
| A11 | additional language | ₹3,999 | per language (implied) | | `:24` `language` "Additional Language" 3999 |

"Ask for the full list" suggests more add-ons exist. None are published. Unknown.

### 2.3 Digital onboarding ("no website required"): `pricing.html:205-220`
Condition: "Combine any of these, or start with just one." (`:210`)

| # | Name (exact) | INR | USD | Unit | Description (exact) | pricing.html | pricing-data.js |
|---|---|---|---|---|---|---|---|
| A12 | Google Business Profile | ₹1,999 | $24 | one-time | Claimed, verified, and optimized for local search + Maps | `:213` | `:20` `gbp` "Google Business Profile Setup" 1999 |
| (A1) | WhatsApp Business Setup | ₹1,999 | $24 | one-time | Business profile, catalog, and click-to-chat (second, different description of A1) | `:214` | `:13` |
| A13 | Social Media Activation | ₹2,000 | $24 | one-time | Instagram + Facebook business profiles, set up and connected | `:215` | **missing** |
| A14 | Zomato + Swiggy Onboarding | From ₹12,999 | From $156 | one-time, starting price | Restaurants: compliance handling, menu pricing strategy, both platforms live | `:216` | **missing** |
| A15 | Local Directory Listings | ₹1,999 | $24 | one-time | Justdial, Practo, Urban Company — whichever fit your business | `:217` | **missing** |

A14 condition (`pricing.html:219`): "Restaurant onboarding scope varies (compliance complexity, menu
size) — the price above is a starting point, confirmed after a quick look at your situation."

### 2.4 Growth services: `pricing.html:223-238`
Condition: "For businesses already online and ready to grow — pick one, or combine a few." (`:228`)

| # | Name (exact) | INR | USD | Unit | Description (exact) | pricing.html | pricing-data.js |
|---|---|---|---|---|---|---|---|
| A16 | Meta/Google Ads Setup | ₹4,499 | $54 | one-time | One-time campaign setup — you control the ad budget directly | `:232` | `:27` `ads-setup` "Meta/Google Ads Setup (one-time)" 4499 |
| A17 | Logo & Brand Kit | ₹3,999 | $48 | one-time | A proper logo plus a small set of brand colors and fonts | `:231` | **missing by this name** (see A9) |
| A18 | Review Management Setup | ₹1,999 | $24 | one-time | Response templates + monitoring routine for Google, Zomato, Swiggy | `:233` | `:28` `review-mgmt-setup` same name 1999 |
| A19 | Social Content Calendar | ₹2,999 | $36 | one-time | A month of post ideas and templates, planned out | `:234` | `:29` `content-calendar` "Social Content Calendar Setup" 2999 |
| A20 | Monthly Growth Plan | ₹2,499/mo | $30/mo | per month | Ongoing updates, monitoring, and a monthly report | `:235` | `:26` `growth-plan` same name 2499 |

### 2.5 Only in the internal price list

| # | Name | INR | Unit | Source | Note |
|---|---|---|---|---|---|
| A21 | Extra Revision Round | ₹1,499 | per round | `pricing-data.js:17` | Not shown on any public page, but `terms.html:115` says the rate is "listed on our Pricing page". |

### 2.6 Count

- `pricing.html` shows 21 add-on entries with 20 distinct names (WhatsApp appears twice).
- `pricing-data.js` lists 17 add-ons (`:13-29`). 16 of them appear on `pricing.html`.
- Together: **21 distinct add-ons**, or 20 if "logo design" (A9) and "Logo & Brand Kit" (A17) are one product.
- Paid services that are mentioned but have no price: "per-request billing" after support
  (`faq.html:110`, `terms.html:134`), a social posting "retainer" (`features.html:163`), and hosting
  "billed at cost" (`faq.html:114`).

---

## 3. Payment and commercial terms

| Topic | What the legacy site says | Source |
|---|---|---|
| Deposit split | 50% upfront to begin, 50% "before final files and domain handover" | `faq.html:126`, `terms.html:112` |
| Deposit in the invoice tool | "Deposit Invoice" and "Final Invoice" each halve every line item's unit price (×0.5); "Quote" and "Full Payment Invoice" use ×1 | `invoices.html:275-278`, `:310-315`, note text `:298` |
| Odd totals | ₹7,999 × 0.5 = ₹3,999.50. Fractions are kept (`maximumFractionDigits: 2`); there is no rounding rule. | `invoices.html:207`, `invoices.js:41-44` |
| Acceptance | "By approving a written quote or paying a deposit, you accept these terms." | `terms.html:106` |
| Start condition | Work starts after written approval (email or signed quote) and the deposit | `terms.html:109` |
| Out-of-scope work | Quoted separately before work goes ahead; "we do not bill for unapproved extra work" | `terms.html:109` |
| Price promise | "What's quoted is what's billed." / "no surprise line items" | `pricing.html:248`, `faq.html:126` |
| Refund before work starts | Deposit refunded in full "less any payment gateway fees already incurred" | `terms.html:119` |
| Refund after work starts | Deposit non-refundable. Mid-project cancellation is invoiced pro-rata against the total for work beyond the deposit. | `terms.html:120` |
| Refund after delivery | None. Post-launch issues are handled through the support window. | `terms.html:121` |
| Refund timeline / method | Not stated | none |
| GST | "GST is added separately if applicable." The Terms page does not mention GST or any tax. | `faq.html:126`; absent from `terms.html:111-112` |
| GST in the invoice tool | One "Tax % (GST if applicable)" field, default 0, applied after discount. No GSTIN, HSN/SAC, place of supply or CGST/SGST/IGST split. The printed header shows only name, email and phone. | `invoices.html:139`, `:290-294`, `:454`; `invoices.js:34-46` |
| Discount | Discount % field, applied before tax | `invoices.html:138`, `:289-292` |
| Currency of invoices | INR. "Final invoices are issued in INR unless agreed otherwise." | `pricing.html:102`, `faq.html:126`, `terms.html:112` |
| USD | "approximate reference conversion, not a live exchange rate"; foreign figures "for reference only and are not binding"; ask for a USD quote, "we'll confirm one at the time of your project" | `pricing.html:97`, `:102`, `:296`; `terms.html:112`; `faq.html:130` |
| Monthly plans | "billed as described in your quote". No billing cycle, minimum term, notice period or cancellation rule. | `terms.html:112` |
| Payment methods | Not stated anywhere (UPI, bank transfer, gateway: unknown) | none |
| Payment due dates / late payment | Not stated. The invoice tool has a free-form due date and an "Overdue" status. | `invoices.html:124`, `:164` |
| Invoice numbering | One counter for every type, quotes included: `AA-INV-0001`, `AA-INV-0002`... The brief asks for separate `AA-Q-0001` and `AA-INV-0001` series. | `invoices.js:26-31`, `:123`; `docs/BRIEF.md:190-191` |
| Price check on the server | None. The server stores whatever unit prices the browser sends. `pricing-data.js` only feeds the "quick add" dropdown. | `invoices.js:55-57`, `:104-118` |

### 3.1 INR/USD toggle logic

- Code: `assets/main.js:151-163`. Each price element carries `data-inr` and `data-usd` strings. The
  toggle swaps `textContent` between them. INR is the default (`applyCurrency('inr')`, `:163`).
  The choice is not remembered between pages.
- There is no exchange-rate constant and no calculation. Every USD figure is typed into the HTML by
  hand.
- Implied rate, from INR ÷ USD: about **₹83.3 per US$1** for every item except the Care Plan
  (₹799 → $10, which implies ₹79.9). ₹2,000 (A13) and ₹1,999 both show $24.
- The plain-text add-ons (`pricing.html:201`) have no USD value, so they stay in INR when the
  toggle is set to USD.
- Only `pricing.html` has the toggle. Prices on `index.html` and `faq.html` are INR only.

---

## 4. Inconsistencies

Severity: **High** means a customer could be misled or billed wrongly. **Med** means the copy
contradicts itself. **Low** means wording or data hygiene.

| # | Item | Value A | Value B | Sev |
|---|---|---|---|---|
| I1 | Extra revision round rate | Terms: extra rounds "billed at the add-on rate listed on our Pricing page" (`terms.html:115`) | No such rate on any public page (`pricing.html:189-238`). Only internal: ₹1,499 (`pricing-data.js:17`). | High |
| I2 | AI search visibility | "on-page SEO, and even AI search visibility — as standard, not an upsell" (`index.html:179`, also `:184`); listed under "Everything included" (`features.html:96`, `:125`) | Add-on for Starter and Growth (`pricing.html:178`, `features.html:187`); sold at ₹3,999 (`pricing.html:196`) | High |
| I3 | Online payments in Custom | Custom includes "Online payments / e-commerce" (`pricing.html:152`); "Payments / booking system" (`index.html:220`) | Custom shows "Add-on" for online payments (`features.html:188`); the generator treats payments as CTA hooks, "not live integrations" (`build-engine.js:131-133`) | High |
| I4 | Custom page count | "12+" (`pricing.html:174`, `features.html:181`) | Site builder: "4 pages" (`site-builder.html:107`); generator builds 4 files (`build-engine.js:134-143`) | High (internal) |
| I5 | Growth page count | "Up to 6 pages" (`pricing.html:136`, `:174`) | Site builder: "3 pages" (`site-builder.html:106`); generator builds 3 files (`build-engine.js:122-129`) | Med (internal) |
| I6 | Audit / quote turnaround | "we'll send a free audit and a fixed quote within 24 hours" (`contact.html:97`) | The audit form collects only business name and website/Instagram, with no email or phone (`contact.html:111-112`), so no reply route exists from the form | High |
| I7 | Data collected vs privacy notice | Notice: "typically your name, business name, phone number, email address" (`privacy.html:106`) | Form collects business name + website only (`contact.html:111-112`); the invoice tool stores client phone and email (`invoices.html:122-123`) in Netlify Blobs (`invoices.js:9`) | Med |
| I8 | On-page SEO / meta tags | "On-page SEO foundations: Proper titles, meta tags..." listed as included for every site (`features.html:123`); "on-page SEO... as standard" (`index.html:179`) | Starter has no Basic SEO (`features.html:186`); Basic SEO Setup "Keywords, meta tags, sitemap, search console" is sold at ₹2,999 for Starter (`pricing.html:191`, `:195`) | Med |
| I9 | Basic SEO on Growth | Growth includes "Basic SEO setup" (`pricing.html:138`) | Basic SEO Setup add-on can be stacked "onto a Starter or Growth build" (`pricing.html:191`, `:195`). This risks selling Growth clients something they already have. | Med |
| I10 | WhatsApp click-to-chat | Included on every site (`features.html:96-97`, `:126`) | Sold as WhatsApp Business Setup, ₹1,999, "Click-to-chat button..." (`pricing.html:194`) | Med |
| I11 | Google Business sync | "Google Business Profile sync" listed as included for every site (`features.html:124`) | Only the Growth card lists it (`pricing.html:138`); GBP also sold at ₹1,999 (`pricing.html:213`) | Med |
| I12 | Ownership "always" | "You own 100% of the code, always" (`index.html:151`) | Ownership transfers only on full and final payment; until then the work belongs to A&A; third-party assets stay under their own licences (`terms.html:128`) | Med |
| I13 | Ownership scope in FAQ | "all source code, design files, and content are yours" (`faq.html:106`) | Only content "created specifically for your project"; third-party assets excluded (`terms.html:128`) | Med |
| I14 | Revisions | Heading "Revisions until it's right" (`pricing.html:250`) | Fixed 1/3/5 rounds (`pricing.html:175`); extra rounds are billed (`terms.html:115`) | Med |
| I15 | GST | "GST is added separately if applicable" (`faq.html:126`) | Terms payment clause is silent on tax (`terms.html:112`); "What's quoted is what's billed" (`pricing.html:248`) | Med |
| I16 | "Not included" list | Terms: domain registration, hosting, stock photo licensing, copywriting, logo, paid advertising, ongoing SEO/marketing "are all available as add-ons" (`terms.html:131`) | Domain registration, hosting and stock photo licensing are not add-ons; ad budget is paid "directly" by the client (`pricing.html:232`) | Med |
| I17 | Custom delivery time | 3–4 weeks (`pricing.html:176`) | "Launch in 5–14 days, typically" (`index.html:150`); meta "launch in days" (`index.html:7`, JSON-LD on every page e.g. `pricing.html:25`); Terms cites only "5–7 days, 10–14 days" (`terms.html:125`) | Low |
| I18 | Custom price | "From ₹34,999" (`pricing.html:148`) | Fixed 34999 "(base)" (`pricing-data.js:9`); JSON-LD `priceRange` "₹7,999 - ₹34,999" on every page (e.g. `pricing.html:39`), which reads as a maximum | Low |
| I19 | Add-ons missing from the internal list | Social Media Activation ₹2,000, Zomato + Swiggy From ₹12,999, Local Directory Listings ₹1,999, Logo & Brand Kit ₹3,999 (`pricing.html:215-217`, `:231`) | Not in `pricing-data.js:12-30`, so the invoice tool cannot quick-add them | Med |
| I20 | Monthly units | "₹799/mo", "₹2,499/mo" (`pricing.html:199`, `:235`) | Bare 799 and 2499 with no unit (`pricing-data.js:25-26`); invoices print "₹799" with no period | Med |
| I21 | Odd price | Social Media Activation ₹2,000 (`pricing.html:215`) | Every other price ends in 999; its USD ($24) matches the ₹1,999 items. Possibly a typo for ₹1,999. Owner to confirm. | Low |
| I22 | Care Plan tiers | "Care Plan starting at ₹799/month" (`faq.html:110`) | Only one Care Plan price exists (`pricing.html:199`) | Low |
| I23 | Care Plan scope | "ongoing edits and hosting management" (`faq.html:110`) | "Hosting, backups, uptime checks, small edits" (`pricing.html:199`) | Low |
| I24 | Help with missing assets | "If you don't have some of these yet, we can help fill the gaps — just ask" (`faq.html:122`) | Copywriting and logo design are excluded and paid (`terms.html:131`, `pricing.html:201`) | Low |
| I25 | Add-on names differ | `pricing.html`: AI/GEO Visibility, Booking System, Online Payments, Care Plan, Google Business Profile, Social Content Calendar, Meta/Google Ads Setup, logo design, extra pages (`:196-199`, `:201`, `:213`, `:232`, `:234`) | `pricing-data.js`: "...Package", "Booking/Appointment System", "...(up to 20 products)", "Monthly Care Plan", "...Setup", "...Calendar Setup", "...(one-time)", "Custom Logo Design", "Extra Page" (`:14`, `:16`, `:20-23`, `:25`, `:27`, `:29`) | Low |
| I26 | Package names | Starter / Growth / Custom (`pricing.html:115`, `:131`, `:146`) | "Starter Package" / "Growth Package" / "Custom Package (base)" (`pricing-data.js:7-9`) | Low |
| I27 | Same add-on, two descriptions | WhatsApp: "Click-to-chat button + product/service catalog in-chat" (`pricing.html:194`) | "Business profile, catalog, and click-to-chat" (`pricing.html:214`) | Low |
| I28 | Online payments for Starter | Popular add-ons, Online Payments included, stack "onto a Starter or Growth build" (`pricing.html:191`, `:198`) | Features table shows "—" (not available) for Starter (`features.html:188`) | Low |
| I29 | Custom card note | "scoped after a free audit call" (`pricing.html:149`) | "scoped after a free audit" (`index.html:219`) | Low |
| I30 | Area served | JSON-LD `areaServed` City "Mumbai" on every page (e.g. `pricing.html:35-38`) | "across the country, and internationally on request" (`contact.html:128`); footer "building for businesses everywhere" (`pricing.html:268`) | Low |
| I31 | Reply time vs hours | "we reply within 24 hours" (`faq.html:139`, `contact.html:117`, `:126`; `index.html:101`) | Hours "Mon–Sat, 10am–7pm IST" (`contact.html:127`). A Saturday-evening message cannot get a reply within 24 hours. | Low |
| I32 | "Most picked" badge | Growth badge "Most picked" (`pricing.html:130`, `index.html:207`) | No clients exist yet: "Case studies fill in here as projects wrap" (`index.html:248`). This is an unverified claim. | Med |
| I33 | Agency price range | "agencies in India typically charge ₹80,000–₹3,00,000" (`pricing.html:111`, `index.html:195`, `faq.html:118`) | No source given. Unverified statistic. | Med |

### 4.1 Noticed in passing (outside this note's scope; pass to the page audit)

- `index.html:243-253`: "A few businesses we've upgraded" shows three example projects ("Local
  plumbing co.", "Neighborhood café", "Family jewelry store") with "Add screenshot" placeholders.
  These read as real work. The brief forbids invented case studies (`docs/BRIEF.md:39-41`).
- `index.html:112-113`: the hero slider labels a fictional "Kline & Sons Plumbing" as "Rebuilt by
  A&A Creations". It should be labelled as an illustration.
- Unverified statistics: "Over 60% of local searches happen on a phone" (`index.html:166`), "8+
  seconds... Most visitors won't wait past 3" (`index.html:168`), "most pages load in under 2.5
  seconds" (`features.html:115`, `index.html:183`).

---

## 5. FAQ

Source: `faq.html:103-132`. There are 7 questions, followed by a CTA band at `:139`. The FAQ has no
FAQPage JSON-LD; the only JSON-LD on the page is LocalBusiness (`:20-43`).

| # | Question (exact) | Answer, one line | Line | Flag |
|---|---|---|---|---|
| F1 | Do I own the website once it's built? | Yes. After final payment, all code, design files and content are the client's; host anywhere; no lock-in. | `:105-106` | **Med.** "all... content are yours" is wider than `terms.html:128`, which excludes third-party assets. "host it anywhere" may not hold for sites that use Netlify Functions/Blobs. |
| F2 | What if I need changes after launch? | Free support window of 7–60 days by tier; after that, pay per request or a Care Plan "starting at ₹799/month for ongoing edits and hosting management". | `:109-110` | **Low-Med.** "starting at" implies tiers that do not exist (I22). "ongoing edits" has no cap; the Care Plan says "small edits". The per-request rate is unpublished. |
| F3 | Do you handle hosting and domains? | Domain set-up and connection at no extra charge; hosting billed at cost, or managed under a Care Plan. | `:113-114` | **Low.** Does not say whose account the hosting and domain sit in. If the client is not the account owner, the ownership promise is weaker. |
| F4 | How is this so much cheaper than an agency? | Agencies charge ₹80,000–₹3,00,000 because of overhead; A&A is lean and reuses a proven build process. | `:117-118` | **Med.** Unverified statistic (I33). |
| F5 | What do you need from me to get started? | Logo, photos, business details, any existing site or Instagram; "we can help fill the gaps". | `:121-122` | **Low.** "help fill the gaps" can read as free (I24). |
| F6 | What's your payment structure? | 50% deposit, 50% before final files and domain handover; written quote and invoice in INR; GST added separately if applicable. | `:125-126` | **Med.** GST is not in the Terms (I15). There is no refund pointer, though Terms §5 has one. |
| F7 | Do you work with businesses outside India? | Yes; INR is primary; a USD quote is confirmed at project time. | `:129-130` | **Low.** Tax treatment of foreign clients (GST on export of services) is not addressed. Needs CA review. |
| CTA | "Still have a question?" | "Send it over — we reply within 24 hours." | `:139` | **Low.** Clashes with Mon–Sat hours (I31). |

Promises the business may not be able to keep (across FAQ and pricing copy):
- "Claimed, verified" Google Business Profile (`pricing.html:213`, `features.html:141`). Google
  controls verification.
- "Structured data so AI assistants recommend you" (`pricing.html:196`). This promises an outcome,
  which conflicts with `terms.html:137` (no guaranteed outcomes or rankings).
- Zomato + Swiggy "compliance handling... both platforms live" (`pricing.html:216`, `features.html:143`).
  The platforms control approval, and the "compliance" scope (FSSAI and similar) is not defined.
- "address kept private if you work from home" (`features.html:141`). Depends on Google's rules.
- "free audit and a fixed quote within 24 hours" (`contact.html:97`). The form cannot support it (I6).

Common pre-sale questions with no FAQ: refunds and cancellation, what delays a timeline, what one
revision round is, whose name the hosting and domain are in, what happens if the balance is not
paid, how personal data is handled, and Care Plan minimum term and cancellation.

---

## 6. Privacy page

Source: `privacy.html:93-136`. Heading "Privacy Policy" (`:96`). "Last updated: July 2026" (`:97`).

### 6.1 What it says

| Topic | Summary | Line |
|---|---|---|
| What is collected | Whatever the person shares via the contact/audit form, WhatsApp or email, "typically" name, business name, phone, email and details about their current website. No hidden tracking or data brokers. | `:105-106` |
| Purposes | Respond to audit or quote requests, talk about projects, send quotes and invoices, give support to clients. No unrelated marketing without "separate consent". | `:108-109` |
| Storage | "project tracking tools and email/WhatsApp systems, accessible only to A&A Creations". "reasonable steps"; no absolute security. | `:111-112` |
| Sharing | No selling, renting or sharing, except (a) service providers strictly needed for the project (e.g. hosting or payment provider), or (b) where law requires it. No providers are named. | `:114-115` |
| Cookies / analytics | "may use basic, privacy-respecting analytics" (page views). No invasive tracking, no selling browsing data. No cookie list. | `:117-118` |
| Rights | Ask what is held, correct it, delete it (except records kept for legal/accounting reasons, such as invoices), by email. No response time. | `:120-121` |
| Retention | Client data: as long as needed for support and legal/accounting duties. Leads that did not convert: deleted "after a reasonable period" (not defined). | `:123-124` |
| Children | Not directed at children; does not knowingly collect data from anyone under 18. | `:126-127` |
| Changes | May update; current version at this URL. No version number, no change log. | `:129-130` |
| Contact | aacreations114119201@gmail.com | `:132-133` |
| Grievance officer | None | none |
| Data Protection Board | Not mentioned | none |
| Withdrawal of consent | Not mentioned | none |
| Nomination | Not mentioned | none |
| Cross-border transfer | Not mentioned | none |
| Breach notification | Not mentioned | none |
| Disclaimer | "general template intended to reflect good data-handling practice under India's Digital Personal Data Protection Act, 2023, and does not constitute legal advice" | `:135` |

What the legacy site actually does but the notice does not disclose (engineering facts, from code):
- Every page loads Google Fonts (`pricing.html:16-18`) and GSAP from cdnjs (`pricing.html:44-45`).
  Both send the visitor's IP address to third parties.
- The audit form posts to Netlify Forms (`contact.html:108`). Netlify is a US-based provider, so
  this is a possible cross-border transfer. Region: unverified.
- Leads and invoices (client name, phone, email) are stored in Netlify Blobs (`invoices.js:9`;
  leads via `leads-store`, `invoices.html:233`).
- Gmail (Google) and WhatsApp (Meta) are named only as "email/WhatsApp systems" (`privacy.html:112`).
- No analytics script was found in `legacy/site-v1/` (search for gtag, GTM, Plausible, Umami,
  GoatCounter, Clarity, Hotjar, Meta Pixel). The "may use analytics" line describes nothing that
  is currently installed.
- The audit form has no notice link and no consent checkbox at the point of collection
  (`contact.html:108-114`).
- The disclaimer at `:135` calls the page "a general template... does not constitute legal advice".
  A business's own privacy notice should state its practices, not disclaim them. The rebuild
  should replace this line, and must not swap it for a compliance claim.

### 6.2 Gap table against DPDP Act 2023 notice expectations

These are engineering gaps only. Every row needs legal review. This note does not say whether the
site meets the law. The DPDP Rules' exact notice contents and commencement dates were **not
checked** here; that research belongs in `docs/COMPLIANCE.md` (`docs/BRIEF.md:145-147`).

| Expectation | Status | Evidence | Engineering gap, needs legal review |
|---|---|---|---|
| Itemised description of personal data collected | Partial | "typically your name, business name, phone number, email address..." (`privacy.html:106`). "typically" makes the list open-ended. Invoice data, form metadata (IP via Netlify) and WhatsApp profile data are not listed. | Write a per-form field list that matches `docs/DATA-MAP.md`. |
| Purpose stated for each item | Partial | Purposes are listed together (`:109`) and not mapped to each data item | Map each field to its purpose. |
| How to withdraw consent | Missing | none | Add a withdrawal route that is as easy as giving consent, plus a consent record. |
| How to exercise rights (access, correction, erasure, grievance, nomination) | Partial | Access, correct and delete by email (`:121`). No nomination, no grievance right, no timeline, no identity-check step. | Add a DSR workflow (Studio) and state response times. |
| How to complain to the Data Protection Board | Missing | none | Add the Board complaint route after the internal grievance route. |
| Grievance contact / officer | Partial | General email for "questions" (`:133`). No named person or role, no response time. | Grievance Officer page with name or role, contact and timelines (`docs/BRIEF.md:161`). Owner must supply the name. |
| Retention periods | Partial | "reasonable period" (`:124`) | Set retention periods and an automatic purge (`docs/BRIEF.md:158-159`). |
| Who data is shared with (processors) | Partial | Generic "hosting or payment provider" (`:115`) | Name the processors actually used (Netlify, Google, Meta, Supabase, Razorpay when added). |
| Cross-border transfer | Missing | none | Record storage regions; disclose any transfer. |
| Notice shown at the point of collection | Missing | Form has no notice link (`contact.html:108-114`) | Short notice and link beside every form. |
| Separate, unticked consent checkbox | Missing | none | Add one per form; never bundle marketing consent with service consent. |
| Separate marketing consent | Partial | Promised (`:109`); no mechanism exists | Separate opt-in, stored as its own consent record. |
| Children | Present (statement only) | Under-18 statement (`:127`) | Add age-gate wording and a written process for when a minor's data arrives (`docs/BRIEF.md:162-163`). |
| Security safeguards | Partial | "reasonable steps" (`:112`) | Describe the controls actually built; do not claim "fully secure". |
| Breach notification | Missing | none | Cover it in `docs/INCIDENT-RESPONSE.md`. |
| Cookies / third-party requests | Partial | Vague analytics line (`:118`); Google Fonts and cdnjs not disclosed | Self-host fonts and scripts (`docs/BRIEF.md:114-115`), then add a cookie policy page. |
| Identity of the business responsible for the data | Partial | Trading name "A&A Creations" only; no legal entity or address | Owner to supply registered business details. |
| Notice language options (English / Eighth Schedule languages) | Missing | English only | Structure the notice for Hindi and Marathi later (`docs/BRIEF.md:98-99`). |
| Version and effective date | Partial | "July 2026", month only (`:97`) | Add a version id and exact date, and store the notice version in each consent record. |
| A&A as processor for client sites | Missing | Not covered | DPA template and client handover pack in Studio (`docs/BRIEF.md:164-168`). |

---

## 7. Terms page

Source: `terms.html:93-149`. Heading "Terms & Conditions" (`:96`). "Last updated: July 2026" (`:97`).

| § | Clause | Summary | Line | Flag |
|---|---|---|---|---|
| 1 | Who these terms cover | Covers web design and development "or related service" by A&A Creations. Accepted by approving a written quote or paying a deposit. | `:105-106` | OK. The business is named only by trading name (see §7.2). |
| 2 | Scope & quotes | Written quote with scope, package/add-ons, timeline and price. Work starts after written approval and deposit. Extra requests quoted first. | `:108-109` | OK. Good clause; keep it. |
| 3 | Payment terms | 50/50; add-ons and monthly plans "as described in your quote"; INR, foreign figures not binding. | `:111-112` | **Vague.** No due dates, payment methods, late-payment rule, tax/GST, monthly plan term or cancellation. |
| 4 | Revisions | Rounds per package; "revision round" = one consolidated set of change requests; extra rounds at the Pricing-page add-on rate. | `:114-115` | **Broken reference.** That rate is not on the Pricing page (I1). The round definition is good; keep it. |
| 5 | Cancellation & refund | Full refund before work starts, minus gateway fees; deposit non-refundable after start, pro-rata invoice; no refund after delivery. | `:117-122` | **Vague.** "work begins" and "work completed" are not measurable. No refund timeline or method. No rule for a client who goes silent or abandons the project. |
| 6 | Timelines | Pricing-page estimates assume timely feedback and content; delays extend the date. | `:124-125` | **Vague.** Does not say when the clock starts. Cites only 5–7 and 10–14 days; Custom 3–4 weeks is missing. |
| 7 | Ownership & IP | Ownership of code, design and project-specific content transfers on full payment; until then it is A&A's; third-party assets stay under their own licences. | `:127-128` | OK as a base. **Missing:** portfolio/showcase rights, licence to reused A&A components and templates (relevant to the module library), and account ownership for hosting and domain. |
| 8 | Not included by default | Domain registration, hosting, stock photo licensing, copywriting, logo, paid ads, ongoing SEO/marketing; "all available as add-ons". | `:130-131` | **Inaccurate.** Not all are add-ons (I16). Third-party subscription costs (booking tools, payment gateway fees, Places API, email services) are not mentioned. |
| 9 | Post-launch support | 7/30/60-day free window; bug fixes and minor tweaks; excludes new features and pages. | `:133-134` | OK. Keep it. |
| 10 | Limitation of liability | No guaranteed outcomes (traffic, leads, sales, rankings); total liability capped at the amount paid for the project. | `:136-137` | **Risky / needs legal review.** No exclusion of indirect loss, no mention of third-party outages, no data-protection carve-out. The no-outcome line conflicts with marketing copy (§5 list). |
| 11 | Client responsibilities | Client responsible for accuracy, legality and rights in content they supply. | `:139-140` | **Partial.** No indemnity. Nothing on the client's own duties as Data Fiduciary for data their site collects. |
| 12 | Governing law | Laws of India; good-faith discussion first; then "the courts where A&A Creations is based". | `:142-143` | **Vague.** The city is not named. JSON-LD implies Mumbai (`pricing.html:31-32`). No arbitration or mediation step. |
| 13 | Changes | May update; the version in force when a quote is approved applies to that project. | `:145-146` | OK. Needs a version id so the "version in force" can be proven. |
| — | Disclaimer | "general template and does not constitute legal advice" | `:148` | **Replace.** The business's own terms should not call themselves a template. |

### 7.1 Clauses that are missing

- Hosting and domain: whose accounts, who pays, what happens at handover.
- Third-party services and their costs or outages (Netlify, Supabase, Razorpay, Google, WhatsApp, Zomato/Swiggy).
- Confidentiality.
- Data protection: A&A as Data Processor for client sites, pointing to a DPA (`docs/BRIEF.md:164-165`).
- Acceptance and sign-off: when a deliverable counts as approved.
- Client inactivity: pause or close a project after N days without response.
- Non-payment of the balance: no handover, and whether a staging site is taken down.
- Monthly plans: billing cycle, minimum term, notice period, what "small edits" includes.
- Termination by A&A.
- Force majeure, severability, entire agreement, electronic acceptance (email approval is already used in §2).
- Taxes: GST if registered; export-of-services treatment for foreign clients.

### 7.2 Entities and addresses

- The only entity named is the trading name "A&A Creations" (`terms.html:106`). There is no legal
  name, entity type (sole proprietorship, LLP or other: unknown), owner name, registered address,
  GSTIN or Udyam number. Whether these exist is unknown. Owner must supply them.
- I found no literal placeholders such as "[City]" or fake street addresses in the Terms or Privacy
  pages. The jurisdiction line avoids naming a place, which is a gap of its own.
- The JSON-LD address on every page has only "Mumbai, Maharashtra, IN", with no street
  (`pricing.html:29-34`).

---

## 8. Placeholders

Scope: the four pages plus `pricing-data.js`. Internal-tool items are listed separately.

| # | Item | Where | Status |
|---|---|---|---|
| P1 | Effective date "Last updated: July 2026" (month only, no version) | `privacy.html:97`, `terms.html:97` | Placeholder-grade. Needs an exact date and version. |
| P2 | Self-described "general template" disclaimers | `privacy.html:135`, `terms.html:148` | Template text. Replace. |
| P3 | Business identity: trading name only; no legal name, entity type, address, GSTIN, registration | all four pages; `invoices.html:454` print header | Missing. Owner to supply. |
| P4 | Jurisdiction "courts where A&A Creations is based" | `terms.html:143` | Unnamed place. Owner to confirm city. |
| P5 | Grievance officer name, role and contact | not present | Missing. Owner to supply (`docs/BRIEF.md:230-231`). |
| P6 | "privacy-respecting analytics" with no named tool | `privacy.html:118` | Describes nothing installed. Remove or name the tool. |
| P7 | "Ask for the full list" of add-ons | `pricing.html:201` | Refers to a list that is not published. Unknown. |
| P8 | "the pricing workbook" | `pricing-data.js:3` | Referenced but not in the repo. Location unknown. Owner to supply if it holds different prices. |
| P9 | JSON-LD `"sameAs": []` | `pricing.html:41` (same on every page) | Empty. Fine until real social profiles exist. |
| P10 | Old placeholders `hello@aacreations.com`, `+91 XXXXX XXXXX`, `aacreations.example` | searched all of `legacy/site-v1/` | **None found.** Real email and phone are used throughout (e.g. `privacy.html:121`, `:133`; footers `pricing.html:273-274`). |

Internal tools (input hints and generator fallbacks, not public copy):
`invoices.html:118` "Spice Route Cafe"; `invoices.html:122` and `site-builder.html:129-130`
"+91 98765 43210"; `invoices.html:123` "client@example.com"; `build-engine.js:146`
"https://REPLACE-WITH-YOUR-DOMAIN.com".

---

## 9. KEEP list

"Verbatim" means carry the text over as it is. "Near-verbatim" means keep it with the fix noted.
All prices stay as they are unless the owner changes them.

Packages and pricing
- Verbatim: package names, taglines, INR prices, price notes and all 18 card bullets (`pricing.html:115-156`).
- Verbatim: comparison rows for pages, revisions, delivery, support and ownership (`pricing.html:174-179`). Merge in the extra Features rows (`features.html:182-188`) after I2, I3 and I8 are resolved.
- Verbatim: every add-on name, price and description (`pricing.html:194-235`, `:201`). Pick one name per item (I25) and one WhatsApp description (I27).
- Verbatim: restaurant onboarding condition (`pricing.html:219`).
- Verbatim: currency note "USD figures are an approximate reference conversion, not a live exchange rate. Final invoices are issued in INR unless agreed otherwise." (`pricing.html:102`) and footer line "Prices shown in INR. Approx. USD conversions for reference only." (`pricing.html:296`).
- Near-verbatim: USD values; keep the figures but generate them from one stated rate (about ₹83.3/US$) in the data file.
- Verbatim: guarantee cards "Price agreed before we start" and "You own everything, on completion" (`pricing.html:248-249`).
- Near-verbatim: "Revisions until it's right" (`pricing.html:250`). Keep the body text and rename the heading (I14).
- Verbatim: trust line "Fixed price before we start — ever" (`index.html:149`). Near-verbatim: "You own 100% of the code, always" (`index.html:151`); add "once paid in full" (I12).
- Near-verbatim: the ₹80,000–₹3,00,000 agency comparison (`pricing.html:111`, `index.html:195`, `faq.html:118`). Keep only if the owner can cite a source; otherwise remove (I33).
- Remove or verify: "Most picked" badge (`pricing.html:130`, `index.html:207`) (I32).
- Add to the data file: Extra Revision Round ₹1,499 (`pricing-data.js:17`), and publish it (I1).

FAQ
- Near-verbatim: F1, F2, F3, F5, F6, F7 (`faq.html:105-130`), with the fixes in section 5.
- Near-verbatim: F4 (`faq.html:117-118`), after the statistic is sourced or dropped.

Terms
- Verbatim: §1 acceptance (`terms.html:106`), §2 scope and quotes (`:109`), revision-round definition in §4 (`:115`), §5 three-stage refund structure (`:119-121`), §6 timeline caveat (`:125`), §7 ownership on full payment plus third-party licences (`:128`), §9 support window scope (`:134`), §10 no-guaranteed-outcomes sentence (`:137`), §11 client content responsibility (`:140`), §13 version-in-force rule (`:146`).
- Near-verbatim: §3 payment (`:112`) plus GST, due dates and methods; §8 not-included list (`:131`) with the "all available as add-ons" claim fixed; §12 governing law (`:143`) with a named city.

Privacy
- Verbatim, only while still true after the rebuild: "We do not collect this information through any hidden tracking or third-party data broker." (`privacy.html:106`); purposes list (`:109`); "We do not use your information for unrelated marketing without your separate consent." (`:109`); rights list with the invoice-retention exception (`:121`); children statement (`:127`).
- Rewrite, not carry over: storage (`:112`), sharing (`:115`), cookies (`:118`), retention (`:124`) and the template disclaimer (`:135`). They are too vague for the gaps in section 6.2.

---

## Open questions for the owner

1. Is "logo design" (₹3,999) the same product as "Logo & Brand Kit" (₹3,999)?
2. Social Media Activation: ₹2,000 or ₹1,999?
3. Custom: does it include online payments and booking, or are they add-ons? How many pages: "12+" or a starting count?
4. Is AI/GEO visibility standard on every build, or an add-on for Starter and Growth?
5. Is WhatsApp click-to-chat standard, with the ₹1,999 add-on covering the full WhatsApp Business profile and catalog?
6. Is the business GST-registered? Legal entity type, registered address, jurisdiction city, grievance officer name?
7. Is there a per-request rate after the support window, and a social-posting retainer price?
8. Where is the "pricing workbook" (`pricing-data.js:3`), and does it differ from these prices?
9. Is the legacy site with the internal tools live at aacreations.netlify.app? If yes, S1 and S2 are live exposures.
