# Audit note 01: public pages and front-end assets (legacy site v1)

Date: 2026-11-22
Scope: `legacy/site-v1/` public pages `index.html`, `features.html`, `work.html`, `contact.html`;
assets `style.css`, `main.js`, `premium-animations.js`, `logo-horizontal.svg`, `logo-mark.svg`,
`og-image.png`; and `robots.txt`, `sitemap.xml`, `netlify.toml`. `pricing.html`, `faq.html`,
`privacy.html` and `terms.html` were only skimmed for the shared header, nav and footer. Another
note covers their content.

Citation format: every path in this note is relative to the repo root. To keep tables short,
`index.html:96` means `legacy/site-v1/index.html` line 96, and `style.css:51` means
`legacy/site-v1/assets/style.css` line 51. The same applies to the other legacy file names.

Method: I read every line of the in-scope files, diffed the shared head, nav and footer across all
8 public pages, checked every `href`, `src` and `action` with a Node script, and computed contrast
ratios with a second Node script. **Nothing was rendered in a browser.** Playwright is not
installed on this machine (`npx --no-install playwright` fails, and there is no global install or
browser cache). Layout findings marked "verify" come from reading the CSS and still need a
360 px and 1280 px browser check.

Secrets: none found in the in-scope files (searched for API keys, tokens, `AIza`, `sk_`, `rzp_`,
"password" and "secret").

---

## Top issues

| # | Issue | Where |
|---|---|---|
| 1 | Invented portfolio. The site shows "A few businesses we've upgraded" with 6 project cards. The brief says no client has paid yet, so these projects do not exist. | `index.html:246-253`, `work.html:7`, `work.html:96-109` |
| 2 | The hero shows a made-up business, "Kline & Sons Plumbing", labelled "Rebuilt by A&A Creations", with a fake "2.1s load time" metric. | `index.html:112-118` |
| 3 | The audit form asks only for a business name and a website. It has no email or phone field, so nobody can be replied to. The page still promises "a free audit and a fixed quote within 24 hours". | `contact.html:97`, `contact.html:108-114` |
| 4 | The form's JS shows "Thanks!" even when the POST fails (it never checks `res.ok`). Its error alert gives a wrong email: `aacreations@gmail.com`. | `main.js:23-29` |
| 5 | The pages contradict themselves. Home and Features say SEO and AI search visibility are "standard, not an upsell", but the comparison table and Pricing list them as add-ons. Home says "You own 100% of the code, always", but FAQ and Pricing say ownership passes after final payment. | `index.html:179`, `features.html:7`, `features.html:186-187`, `index.html:151`, `faq.html:105`, `pricing.html:249` |
| 6 | With JS off or blocked, the whole page stays invisible. `body` starts at `opacity:0` and `.reveal` sections stay hidden. The same pattern delays LCP. | `style.css:368-369`, `style.css:162`, `main.js:3-9` |
| 7 | The site loads code from third parties: Google Fonts, plus GSAP from cdnjs as render-blocking `<head>` scripts with no SRI. These requests leak visitor IPs. | every page, lines 16-18 and 44-45 |
| 8 | `netlify.toml` sets no security headers (no CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy or frame-ancestors). `publish = "."` probably publishes function source code. `robots.txt` lists every internal tool URL. | `netlify.toml:1-48`, `robots.txt:3-11` |
| 9 | Accessibility gaps. The form has no labels. The collapsed mobile menu keeps its links focusable. The amber focus ring on buttons has 1.65:1 contrast. The reduced-motion override leaves infinite animations running. Heading levels skip. There is no `<main>` and no skip link. | Section 7 |

---

## 1. Page inventory

### Shared shell (identical on all 8 public pages)

I diffed lines 1-91 and the footer of all 8 pages against `index.html`. Only the `<title>`,
description, `og:*` tags, canonical and the nav `class="active"` differ. The footer is
byte-identical. Nothing is templated: about 90 lines of head, sprite and nav plus about 40 lines of
footer are copy-pasted into every page.

| Part | Content | Lines (index) |
|---|---|---|
| Head | Title, description, OG and Twitter tags, canonical, data-URI SVG favicon, Google Fonts preconnect and stylesheet, `assets/style.css`, LocalBusiness JSON-LD, GSAP and ScrollTrigger from cdnjs | `index.html:4-45` |
| SVG sprite | 13 icon `<symbol>`s (bolt, check, shield, search, chat, layers, globe, clock, tag, smartphone, code, swap, menu) | `index.html:48-62` |
| Nav | Inline logo SVG linking to `index.html` (`aria-label="A&amp;A Creations home"`); links Home, Features, Pricing, Work, FAQ, Contact; CTA "Get a free audit" to `contact.html`; hamburger `button.nav-toggle` | `index.html:63-91` |
| Footer | Blurb "Modern websites for local businesses that outgrew their old one. Based in India, building for businesses everywhere."; Contact column (mailto and tel, both correct); Site column (Features, Pricing, Work, FAQ; no Home or Contact); Legal column (Terms & Conditions, Privacy Policy); "© 2026 A&A Creations. All rights reserved."; "Prices shown in INR. Approx. USD conversions for reference only." | `index.html:270-306` |
| Scripts | `assets/main.js`, `assets/premium-animations.js` at the end of body | `index.html:307-308` |
| WhatsApp FAB | `https://wa.me/918454021541?text=Hi%20A%26A%20Creations%2C%20I%27d%20like%20a%20free%20website%20audit`, `target="_blank" rel="noopener"`, `aria-label="Chat on WhatsApp"`, placed after the scripts | `index.html:309-311` |

### index.html (Home)

Purpose: the main landing page. It pitches rebuilding outdated small-business sites.
Title: "A&A Creations — We rebuild the websites you outgrew" (`index.html:6`).

| # | Section | Key copy (exact) | CTAs and targets | Lines |
|---|---|---|---|---|
| 1 | Hero | Eyebrow "For local & small businesses in India". H1 "Your website is still stuck in **2014.** Let's fix that." Lede "We rebuild outdated one-page and DIY websites into fast, modern sites that actually bring in customers — fixed pricing by the features you need, full code ownership, no agency-sized invoices." Fine print "No obligation · reply within 24 hrs" | "Get a free site audit" to `contact.html`; "See pricing" to `pricing.html` | 93-102 |
| 2 | Before/after slider | After pane: "Rebuilt by A&A Creations", "Kline & Sons Plumbing", chips "Mobile-optimized", "SSL secured", "2.1s load time", fake button "Book a service →" (a div, not a link). Before pane: "EST. 2009", "Kline & Sons Plumbing Co.", "Welcome to are website…", "Under Construction", "Best Viewed in IE6", "Visitors: 004,213" | Range input (keyboard), drag handle | 104-143 |
| 3 | Trust strip | "Fixed price before we start — ever" / "Launch in 5–14 days, typically" / "You own 100% of the code, always" / "Mobile-first, on every single build" | none | 147-154 |
| 4 | Signals ("The signs") | H2 "How to tell your site is holding you back"; 6 cards: single page, free builder, broken on mobile, no clear contact, slow to load, invisible to AI search | none | 156-172 |
| 5 | What you get | H2 "Every build includes the fundamentals agencies charge extra for"; 3 feature cards | "See the full feature list →" to `features.html` | 174-188 |
| 6 | Pricing teaser | H2 "Fixed prices, no surprises"; Starter ₹7,999 (5–7 days), Growth ₹19,999 (10–14 days, pill "Most picked"), Custom from ₹34,999 | 3 × "See details" to `pricing.html`; "Full pricing page has a currency toggle →" to `pricing.html` | 190-226 |
| 7 | Process | H2 "From outdated to launched, in four steps": Free audit, Fixed quote, Build & review, Launch & support | none | 228-241 |
| 8 | Work | Eyebrow "Recent work"; H2 "A few businesses we've upgraded"; "Case studies fill in here as projects wrap."; 3 cards with "Add screenshot" thumbnails | "See more work →" to `work.html` | 243-257 |
| 9 | CTA band | H2 "Send us your website (or your competitor's)."; "Free, no-obligation audit — we'll tell you exactly what's working, what isn't, and what it'd cost to fix." | "Get your free audit" to `contact.html` | 259-269 |

### features.html

Purpose: list what every build includes, the non-website services, and the package comparison.
Title: "Features — A&A Creations" (`features.html:6`).

| # | Section | Key copy (exact) | CTAs | Lines |
|---|---|---|---|---|
| 1 | Page banner | H1 "Everything included, mapped out"; lede "This isn't a template dumped online. Every site we ship is checked against this list before it goes live." | breadcrumb Home | 93-99 |
| 2 | Feature groups | "Design & experience" (Mobile-first, Custom layout not a reused template, Accessible by default); "Performance & technical foundation" (Fast load times, SSL & security basics, Clean portable code); "Growth & visibility" (On-page SEO, Google Business Profile sync, AI search visibility, WhatsApp click-to-chat) | none | 101-131 |
| 3 | Not just websites | H2 "Get found everywhere your customers already are"; GBP, WhatsApp Business, Zomato & Swiggy onboarding, Social media activation, Local directory listings, Pick what you need | "See pricing for these →" to `pricing.html#onboarding` (anchor exists) | 133-150 |
| 4 | Beyond the launch | H2 "Already online? Let's get you more business"; Logo & brand kit, Meta/Google Ads setup, Review management, Social content calendar, Monthly growth plan, Mix and match | "See pricing for these →" to `pricing.html#growth` (anchor exists) | 152-169 |
| 5 | Compare table | Starter / Growth / Custom × 11 rows (pages, mobile-first, contact form, gallery, booking form, basic SEO, AI/GEO, payments, revisions 1/3/5, support 7/30/60 days, code ownership) | "See full pricing →" to `pricing.html` | 171-197 |
| 6 | CTA band | "Ready to see this on your business?" | "Get your free audit" to `contact.html` | 199-206 |

### work.html

Purpose: portfolio. All of it is placeholder.
Title: "Our Work — A&A Creations"; meta "See examples of outdated business websites rebuilt by A&A
Creations into modern, mobile-first sites." (`work.html:6-7`).

| # | Section | Key copy (exact) | CTAs | Lines |
|---|---|---|---|---|
| 1 | Banner | H1 "A few businesses we've upgraded"; lede "Case studies fill in here as projects wrap — this is a placeholder layout ready for real screenshots and client quotes." | breadcrumb | 93-99 |
| 2 | Portfolio grid | 6 cards, each with an "Add screenshot" thumbnail: Local plumbing co., Neighborhood café, Family jewelry store, Local accounting firm, Neighborhood salon, Local tutoring center. Each has a before → after line | none (cards are not links) | 101-112 |
| 3 | CTA band | "Want your business featured here next?" | "Get your free audit" to `contact.html` | 114-121 |

### contact.html

Purpose: audit request and contact details.
Title: "Contact — A&A Creations"; meta "Get a free website audit and fixed quote from A&A Creations. We
reply within 24 hours." (`contact.html:6-7`).

| # | Section | Key copy (exact) | CTAs | Lines |
|---|---|---|---|---|
| 1 | Banner | H1 "Let's fix your website"; lede "Send us your business name and current website (or Instagram) — we'll send a free audit and a fixed quote within 24 hours." | breadcrumb | 93-99 |
| 2 | Form band | H2 "Free, no-obligation audit"; Netlify form `audit-request` (see section 4) | "Get free audit" submit | 101-121 |
| 3 | Contact cards | Email (mailto link) "We reply within 24 hours."; Phone / WhatsApp "+91 8454 021 541" **as plain text, not a link** with "Mon–Sat, 10am–7pm IST"; Based in: "India — working with local businesses across the country, and internationally on request." | mailto only | 123-131 |

### Pages covered by another note (skimmed only)

| Page | Purpose (one line) | Shared shell |
|---|---|---|
| `pricing.html` | Packages, compare table, add-ons, onboarding (`#onboarding`), growth (`#growth`), INR/USD toggle | identical |
| `faq.html` | Accordion FAQ driven by `main.js:129-149` | identical |
| `privacy.html` | "Privacy Policy" | identical |
| `terms.html` | "Terms & Conditions" | identical |

Pages the brief asks for that do not exist: About, Cookie Policy, Grievance Redressal, a separate
website-audit request flow, and a custom 404 page. The brief also calls the privacy page a
"Privacy Notice", but the legacy page is named "Privacy Policy".

---

## 2. Claims audit

Context: the brief's cost constraint says "until my first paying client". On that basis there are no
past clients. Any copy that implies past projects, sales data or measured results is invented.

Classes: **OK** = can stay as written. **Needs evidence** = keep only if the owner confirms it or a
source or measurement backs it. **Must remove** = false, contradictory or misleading as written
(remove or rewrite).

### Past work, clients and results

| Claim (exact) | File:line | Class | Note |
|---|---|---|---|
| "Recent work" (eyebrow) | `index.html:246` | Must remove | There is no recent work. |
| "A few businesses we've upgraded" | `index.html:247`, `work.html:96` | Must remove | Invented. Replace with an honest "be our first case study" state. |
| "Local plumbing co." / "One-page Wix site → 5-page booking-ready site." | `index.html:251`, `work.html:104` | Must remove | Presented as a delivered project. |
| "Neighborhood café" / "No website → menu, hours, and online ordering link." | `index.html:252`, `work.html:105` | Must remove | Same. |
| "Family jewelry store" / "Outdated flash-era site → modern catalog + inquiry form." | `index.html:253`, `work.html:106` | Must remove | Same. |
| "Local accounting firm" / "…credibility-focused site with client portal link." | `work.html:107` | Must remove | Same. |
| "Neighborhood salon" / "Instagram-only presence → full booking-enabled site." | `work.html:108` | Must remove | Same. |
| "Local tutoring center" / "Outdated PDF brochure → enrollment-ready website." | `work.html:109` | Must remove | Same. |
| Meta: "See examples of outdated business websites rebuilt by A&A Creations…" | `work.html:7`, `work.html:9` | Must remove | Search snippet asserts real examples. |
| "Case studies fill in here as projects wrap — this is a placeholder layout ready for real screenshots and client quotes." | `work.html:97` | Must remove | Honest, but it is a developer note shown to the public. Replace with a designed empty state. |
| "Rebuilt by A&A Creations" over "Kline & Sons Plumbing" | `index.html:112-113` | Must remove | Fictional business presented as a client. Label the whole slider as an illustration. |
| Chip "2.1s load time" | `index.html:118` | Must remove | Made-up metric, even inside the mock. |
| "Fast, mobile-first, and built to convert — booking form, live availability, and reviews front and center." | `index.html:114` | OK only if labelled as an illustration | |
| Old pane: "EST. 2009", "Visitors: 004,213", "Best Viewed in IE6", "Under Construction" | `index.html:129-136` | OK only if labelled as an illustration | Jokey mock content. |
| Pill "Most picked" on Growth | `index.html:207` (also `pricing.html:130`) | Must remove | No sales exist, so nothing has been picked. Use "Recommended" if the owner wants a highlight. |

### Statistics and market claims (no source given)

| Claim (exact) | File:line | Class | Note |
|---|---|---|---|
| "Over 60% of local searches happen on a phone." | `index.html:166` | Needs evidence | Needs a cited, current source, or remove the number. |
| "Old templates and unoptimized images can take 8+ seconds to load. Most visitors won't wait past 3." | `index.html:168` | Needs evidence | Needs a source, or soften to "can be slow, and visitors leave". |
| "Customers increasingly ask ChatGPT or Google's AI Overviews for recommendations." | `index.html:169` | Needs evidence | Soft claim. A source would help. |
| "Old sites without structured content don't get surfaced there at all." | `index.html:169` | Must remove | Absolute claim ("at all") that is not true. |
| "For context: agencies in India typically charge ₹80,000–₹3,00,000 for this scope of work." | `index.html:195` (also `pricing.html:111`) | Needs evidence | Unsourced market comparison. Remove unless backed by a citable source. |
| "Every build includes the fundamentals agencies charge extra for" | `index.html:178` | Needs evidence | Unverifiable claim about competitors. Suggest "Every build includes…". |
| "…a competitor whose site simply looks more trustworthy." | `index.html:161` | OK | Rhetorical, not a factual claim. |
| "A one-tap button straight to your WhatsApp — where most Indian customers actually want to reach you." | `features.html:126` | Needs evidence | Soften ("where many customers prefer to message") or cite. |

### Contradictions (fix in the rebuild data file)

| Claim (exact) | File:line | Class | Conflicts with |
|---|---|---|---|
| "Mobile-first design, fast load times, clean code, on-page SEO, and even AI search visibility — as standard, not an upsell." | `index.html:179` | Must remove | Compare table: Basic SEO is "—" for Starter and AI/GEO is "Add-on" for Starter and Growth (`features.html:186-187`, `pricing.html:178`). AI/GEO is sold at ₹3,999 and Basic SEO at ₹2,999 (`pricing.html:195-196`). |
| Meta: "Every A&A Creations website includes … SEO foundations, and AI search visibility as standard." | `features.html:7`, `features.html:9` | Must remove | Same conflict. |
| "Structured data so ChatGPT and Google AI Overviews can find you." | `index.html:184` (similar: `features.html:125`) | Must remove (reword) | Cannot be promised. Suggest "Structured data that helps search engines and AI assistants understand your business." |
| "You own 100% of the code, always" | `index.html:151` | Must remove (reword) | FAQ: "Once final payment clears, all source code… are yours" (`faq.html:105`). Pricing: "ownership transfer to you the moment final payment clears" (`pricing.html:249`). |
| "No lock-in … you can take the code anywhere, anytime." | `features.html:117` | Must remove (reword) | Same ownership condition. |
| "Custom layout, not a reused template" / "not a generic drag-and-drop theme" | `features.html:108` | Must remove (reword) | The rebuild plans vertical starter templates and a site generator (brief section 5). Suggest "Built around your business, not a drag-and-drop theme." |
| "Launch in 5–14 days, typically" | `index.html:150` | Needs evidence | Custom is "3–4 weeks" (`pricing.html:176`). Also a capacity promise for a one-person business. |

### Service promises and policies (owner must confirm)

| Claim (exact) | File:line | Class | Note |
|---|---|---|---|
| "No obligation · reply within 24 hrs" | `index.html:101` | Needs evidence | Owner to confirm the response time. |
| "…we'll send a free audit and a fixed quote within 24 hours." | `contact.html:97` | Needs evidence | Hard promise for a solo developer. The form also collects no contact field (section 4). |
| "We reply within 24 hours." | `contact.html:7`, `contact.html:126`, success text `contact.html:117` | Needs evidence | Same. |
| "Mon–Sat, 10am–7pm IST" | `contact.html:127` | Needs evidence | Owner to confirm the hours. |
| "India — working with local businesses across the country, and internationally on request." | `contact.html:128`; footer "building for businesses everywhere" `index.html:275` | Needs evidence | Fine if true. It conflicts with JSON-LD `areaServed: Mumbai` (section 6). |
| "one-time · 5–7 days" (Starter), "10–14 days" (Growth) | `index.html:202`, `index.html:211` | Needs evidence | Delivery-time promises. Must match the pricing data file. |
| "…still gets you online and taking orders or enquiries this week." | `features.html:138` | Needs evidence | Depends on third parties (Google verification, Zomato and Swiggy approval). |
| "send you a short video walking through exactly what's costing you customers" | `index.html:235` | Needs evidence | Process promise. Owner to confirm he will record videos. |
| "sharing a live preview link so you can comment directly on it" | `index.html:237` | Needs evidence | Needs a real commenting tool. Netlify deploy previews alone do not give clients a comment tool without accounts (unverified). |
| "stay on for a support window" | `index.html:238` | OK | Matches the 7/30/60-day rows (`features.html:190`). |
| "Every site we ship is checked against this list before it goes live." | `features.html:97` | Needs evidence | OK once the Studio launch checklist exists (brief section 4). |
| "Accessible by default" / "Readable contrast, visible focus states, and screen-reader-friendly markup." | `features.html:109` | Needs evidence | The legacy site itself fails several checks (section 7). Keep only once builds pass an audit. |
| "Most pages load in under 2.5 seconds." | `index.html:183`, `features.html:115` | Needs evidence | No measurements exist. Back it with Lighthouse or CrUX data from real builds, or say "built for fast loading". |
| "fast, modern sites that actually bring in customers" | `index.html:97` | Needs evidence | Outcome promise. Soften ("built to turn visitors into enquiries"). |
| "Google Business Profile sync — Your hours, reviews, and map location connected and consistent everywhere." | `features.html:124` | Needs evidence | "Sync" implies an automated integration. Say "setup and consistency check" unless a real sync is built. |
| "Claimed, verified, and optimized…" (GBP) | `features.html:141` | Needs evidence | Google controls verification. Say "we handle the verification steps". |
| "Zomato & Swiggy Onboarding — Full setup for restaurants — compliance document handling…" | `features.html:143` | Needs evidence (owner decision) | Restaurant onboarding usually needs FSSAI, PAN, GST and bank details. The brief says "Do not collect Aadhaar, PAN, bank or card numbers anywhere… stop and ask me." The owner must decide how this service works without A&A holding those documents. |
| "We configure your first campaign properly; you control and own the ad budget directly." | `features.html:161` | OK | Clear scope. |
| "nothing here requires a long-term commitment to begin" | `features.html:165` | OK | Policy. Owner to keep it true. |
| "Fixed price before we start — ever" | `index.html:149` | OK | Policy. Matches `pricing.html:248`. |
| "Mobile-first, on every single build" | `index.html:152` | OK | Commitment within the owner's control. |
| "HTTPS by default, plus the small security hygiene most old sites are missing." | `features.html:116` | OK | Netlify gives free TLS. Do not escalate this to "fully secure". |
| "Free, no-obligation audit…" | `index.html:264`, `contact.html:105-106` | OK | Policy. |
| OG image text "fixed price, fast turnaround" | `assets/og-image.png` | OK | |

### Things looked for and not found

No testimonials, star ratings, review counts, "trusted by" logos, awards, client logos, team-size
claims, years-in-business claims (other than the joke "EST. 2009" in the old-site mock),
money-back guarantees or "DPDP compliant" / "fully secure" wording in the in-scope files. JSON-LD
has no `aggregateRating` or `review`.

---

## 3. Placeholders and dead ends

| Item | File:line | Detail |
|---|---|---|
| **Wrong email** | `main.js:29` | `alert("Something went wrong sending that — please email aacreations@gmail.com directly instead.")`. The real address is `aacreations114119201@gmail.com`. Users would email a stranger's inbox. |
| Old placeholders `hello@aacreations.com` and `+91 XXXXX XXXXX` | none | Not present in any in-scope file. The footer, contact cards and JSON-LD use the correct email and phone. |
| Example domains | `index.html:109` ("yourbusiness.com"), `index.html:126` ("http://klineplumbing-site.old.com") | Text inside the slider mock, not links. Fine only inside a labelled illustration. `aacreations.example` (from the older copy) is not present here. |
| Hard-coded live domain | 49 occurrences of `aacreations.netlify.app` across the 8 pages (5 per page: `og:image`, `og:url`, canonical, JSON-LD `url` and `image`), `robots.txt:13` and `sitemap.xml` (8) | Unverified whether the owner controls this Netlify subdomain. The rebuild must take the domain from one config value. |
| Placeholder thumbnails "Add screenshot" | `index.html:251-253`, `work.html:104-109` | No images exist. The cards look unfinished. |
| Fake button | `index.html:120` | "Book a service →" is a styled `div` inside the mock. Fine inside a labelled illustration. |
| Phone not clickable on the contact page | `contact.html:127` | "+91 8454 021 541" is plain text. There is no `tel:` or `wa.me` link in the contact card (the footer has `tel:`). This is a dead end for mobile visitors. |
| No reply channel on the audit form | `contact.html:108-114` | See section 4. The main conversion path cannot work as promised. |
| `#` links, lorem ipsum, TODO, FIXME | none | None found. The brief wants `TODO(real-content)` markers on every placeholder, and there are none. |
| Broken internal links or anchors | none | All internal `href`s on the 8 pages resolve to real files. `pricing.html#onboarding` and `pricing.html#growth` resolve. Sprite `#i-*` refs resolve. |
| Missing images | none referenced | There are no `<img>` tags on any public page. The only image URL is `og:image`, and the file exists. |
| Unused assets | `assets/logo-horizontal.svg`, `assets/logo-mark.svg` | Nothing references them. The nav uses an inline copy and the favicon uses a data-URI copy. |
| Form action | `contact.html:108` | There is no `action` attribute. It relies on Netlify Forms (`data-netlify="true"`), which only works when deployed on Netlify. On any other host, `main.js` still shows "Thanks!" (section 4). |
| Footer gaps | `index.html:286-298` | The footer "Site" column has no Contact or Home link. There is no Cookie Policy, Grievance or About link because those pages do not exist. |
| Hard-coded year | `index.html:302` | "© 2026" is static text on every page. |
| No custom 404 | n/a | There is no `404.html` in `legacy/site-v1/`. Netlify's default page would show. |

---

## 4. Forms

There is exactly one form on the public pages: `contact.html:108-114`. No other page has a
`<form>`. The home and features CTAs only link to `contact.html`.

| Aspect | Finding |
|---|---|
| Name and ID | `name="audit-request"`, `id="auditForm"`, class `cta-form` |
| Method and action | `method="POST"`, no `action`. Netlify attributes: `data-netlify="true"`, `netlify-honeypot="bot-field"` |
| Fields | `form-name` (hidden, value `audit-request`); `bot-field` (honeypot, inside `<p style="position:absolute;left:-9999px;" aria-hidden="true">`, `tabindex="-1"`, `autocomplete="off"`); `business-name` (`type="text"`, placeholder "Business name", **required**); `website-or-instagram` (`type="text"`, placeholder "Current website or Instagram", optional) |
| Missing fields | **No email, phone or name field.** The business cannot be contacted. The brief asks for: name, phone or email, business name, website or Instagram URL, message. |
| Labels | None. Placeholder text only, which fails WCAG 1.3.1, 3.3.2 and 4.1.2. The placeholder colour `#7a8195` on `#1f222c` is 4.08:1, which fails 4.5:1. |
| Limits | No `maxlength`, `pattern`, `autocomplete` or `inputmode`. |
| Validation | Browser-native `required` only. No server-side validation (there is no server code for this form). |
| JS handling | `main.js:13-31`. Intercepts submit, `fetch('/', {method:'POST', body: URLSearchParams})`, then hides the form and shows `#formSuccess`. **Never checks `response.ok`**, so a 404, 405 or 500 still shows "Thanks!". On network failure it calls `alert()` with the **wrong email** (`main.js:29`). No timeout and no double-submit guard. |
| Success state | `contact.html:115-118`, toggled with `style.display='flex'`. No `role="status"` or `aria-live`, and focus is not moved, so screen-reader users get no confirmation. Focus is lost when the form is hidden. |
| Where data goes | Netlify Forms. Submissions are stored in the Netlify dashboard (Netlify is a US company, so this is a cross-border transfer). Netlify's own docs say its spam filter uses Akismet, a further third party (not re-checked today). Email notifications, if any, are set in the Netlify UI and are not visible in the repo (unknown). No mailto, no WhatsApp, no other third-party form service. |
| Consent and notice | **None.** No consent checkbox, no privacy-notice link near the form, no purpose or retention text, no age wording. The brief requires all of these. |
| Spam controls | Honeypot only (plus Netlify's built-in filter). No CAPTCHA (for example Turnstile) and no rate limiting. |
| Brief conflict | The brief says forms must post to a server-side function, not straight to a third party. The cost section allows "Netlify Forms plus a server-side function". Today it is Netlify Forms only. |
| Free tier | Netlify Forms has a monthly free submission cap that has changed over time. Check the current plan page before launch (unverified today). |
| Mobile layout | `.cta-band` keeps `padding:60px 48px` at every width (`style.css:287`), and inputs have `min-width:220px` (`style.css:293`). At 360 px the band's inner width is 312 − 96 = 216 px, so the inputs are about 4 px too wide and get clipped by `overflow:hidden`. Verify in a browser. |

Other interactive controls in `main.js` (not forms): the FAQ accordion (`main.js:129-149`) and the
currency toggle (`main.js:152-163`). See section 7 for their ARIA gaps.

---

## 5. Third-party requests

Every public page loads the same set (lines 16-18 and 44-45 on each page).

| Origin | What | Loaded when | Leaks | SRI | Rebuild action |
|---|---|---|---|---|---|
| `https://fonts.googleapis.com` | CSS for Fredoka 300–700 and JetBrains Mono 400–500 (`display=swap`) | Every page view, render-blocking `<link rel="stylesheet">` (plus `preconnect`) | Visitor IP, User-Agent and Referer to Google | n/a | Self-host (both fonts are SIL OFL) |
| `https://fonts.gstatic.com` | Font files | Every page view (`preconnect` with `crossorigin`) | IP to Google | n/a | Self-host |
| `https://cdnjs.cloudflare.com` | `ajax/libs/gsap/3.12.5/gsap.min.js` and `ScrollTrigger.min.js` | Every page view, **in `<head>` with no `defer` or `async`** (render-blocking) | IP to Cloudflare | **None** (no `integrity`, no `crossorigin`). A compromised CDN file would run on the contact form page. | Drop GSAP, or install it from npm and self-host it. Check GSAP's current licence terms before reuse. |
| `https://wa.me/918454021541?...` | WhatsApp click-to-chat link | Only on click (no automatic request) | On click: IP and the prefilled message to WhatsApp/Meta | n/a | Keep (the brief asks for it). Mention it in the privacy notice. |
| `mailto:` and `tel:` | Links | On click | none | n/a | Keep |
| Netlify Forms (same origin) | Form POST to `/` | On submit | Form data stored by Netlify; spam check via Akismet (per Netlify docs) | n/a | Replace with a server-side function plus a consent record |
| Social scrapers | `og:image` at `https://aacreations.netlify.app/assets/og-image.png` | When a link is shared | none for visitors | n/a | Keep, self-hosted |

Not present: analytics, tag managers, pixels, iframes, map embeds, video embeds and external
images. The favicon is an inline `data:` URI (`index.html:15`).

---

## 6. SEO

### Titles and descriptions

| Page | Title (chars) | Meta description (chars) | Canonical / `og:url` |
|---|---|---|---|
| index | "A&A Creations — We rebuild the websites you outgrew" (51) | 195. **Too long**: snippets usually cut at about 155-160. | `https://aacreations.netlify.app` (no trailing slash; the sitemap uses `/`) |
| features | "Features — A&A Creations" (24) | 129. States "AI search visibility as standard", which is false (section 2). | `/features.html` |
| work | "Our Work — A&A Creations" (24) | 100. Asserts invented examples. | `/work.html` |
| contact | "Contact — A&A Creations" (23) | 86 | `/contact.html` |
| pricing / faq / privacy / terms | 23 / 19 / 30 / 34 | 121 / 98 / 98 / 91 | own `.html` URL |

All titles and descriptions are unique. Titles are short and generic: they carry no keyword such
as "website design Mumbai" or "small business websites India".

### Open Graph and Twitter

| Tag | Present | Note |
|---|---|---|
| `og:title`, `og:description`, `og:type=website`, `og:image`, `og:url` | yes, on every page | `og:url` matches the canonical |
| `og:site_name`, `og:locale` (`en_IN`), `og:image:alt`, `og:image:width` and `og:image:height` | **missing** | |
| `twitter:card=summary_large_image` | yes | No `twitter:title`, `twitter:description` or `twitter:image`. They fall back to the OG tags, which is acceptable. |
| OG image | `assets/og-image.png` | **1200 × 400 px** (3:1, RGB, 55 KB, no text chunks). Large-image cards expect about 1.91:1 (1200 × 630), so it will be cropped or letterboxed. It also uses a **different mark** from the logo (see section 8). |

### JSON-LD

The same block is on all 8 pages (`index.html:20-43`).

| Field | Value asserted | Assessment |
|---|---|---|
| `@type` | `LocalBusiness` | Acceptable. A subtype such as `ProfessionalService` would be more precise. The same block on every page is redundant but harmless. |
| `name` | "A&A Creations" | OK. Whether this is a registered business name is unknown. |
| `description` | Same as the home meta, including "launch in days" | Delivery promise (section 2) |
| `url` | `https://aacreations.netlify.app` | Hard-coded |
| `telephone` | `+918454021541` | Correct |
| `email` | `aacreations114119201@gmail.com` | Correct |
| `address` | `PostalAddress`: `addressLocality` "Mumbai", `addressRegion` "Maharashtra", `addressCountry` "IN"; no street or postcode | **Unverified.** The brief names Mumbai as a target market, not the owner's location. Owner to confirm. A home-based business may not want a street address published. |
| `areaServed` | `City` "Mumbai" | Conflicts with "across the country, and internationally" (`contact.html:128`) and "building for businesses everywhere" (footer) |
| `priceRange` | "₹7,999 - ₹34,999" | Inaccurate: Custom is "From ₹34,999", and onboarding and monthly plans fall outside this range |
| `image` | og-image URL | OK |
| `sameAs` | `[]` | Empty array. Remove it, or add real profiles once they exist. |
| Not present | `aggregateRating`, `review`, `openingHours`, `FAQPage` (not even on `faq.html`), `BreadcrumbList` (pages show breadcrumbs), `Service` and `Offer` | The brief asks for Organization/LocalBusiness **and FAQ** JSON-LD. No fake ratings were found, which is good. |

### Sitemap and robots

| File | Finding |
|---|---|
| `sitemap.xml:1-43` | Valid `urlset` with the 8 public URLs, all with `.html`, matching the canonicals. Home is `/`. `changefreq` and `priority` are set (Google ignores both). There is no `lastmod`, which would be the useful field. Internal tools are correctly excluded. |
| `robots.txt:1-13` | `Allow: /` plus `Disallow` for all 9 internal tool pages, and a `Sitemap:` line with the right URL. **Problem 1:** it publishes a list of every internal tool URL to anyone. **Problem 2:** `Disallow` stops crawlers from fetching those pages, so they never see the `X-Robots-Tag: noindex` header set in `netlify.toml`. The bare URLs can still be indexed if linked from elsewhere. Real protection is auth plus noindex, not robots.txt. |

Other SEO notes:
- Each page has exactly one `<h1>`.
- `lang="en"` is set. `en-IN` would be more precise, and the brief plans Hindi and Marathi later. There are no `hreflang` tags.
- The hero is HTML text, not an image, which is good for LCP. But the LCP element is hidden behind the `body` fade-in and the GSAP entrance (section 7, motion).
- Render-blocking resources in `<head>`: the Google Fonts CSS and two GSAP scripts.

---

## 7. Accessibility

Static review only. A real axe or Lighthouse run is still needed.

### Structure and headings

| Finding | Where |
|---|---|
| No `<main>` element on any page. No skip link (WCAG 2.4.1). | all pages (grep for `<main` returns 0) |
| Home wraps the hero in `<header class="hero">` (banner landmark) while `<nav>` sits outside it. Odd landmark order. | `index.html:63`, `index.html:93` |
| The slider mock adds two extra `<h2>`s ("Kline & Sons Plumbing", "Kline & Sons Plumbing Co.") to the page outline. Screen readers also read the fake typo text. The mock should be `aria-hidden` or a single labelled figure. | `index.html:113`, `index.html:130` |
| Heading skips: home h2 → h4 for feature cards (`index.html:182`); features h1 → h4 (`features.html:107`, because group labels are `div`s) and h2 → h4 (`features.html:141`, `features.html:160`); work h1 → h3 (`work.html:104`); footer h2 → h4 on every page (`index.html:278`). | as listed |
| Pricing plan names are `div`s, not headings, so the plans cannot be reached by heading navigation. | `index.html:199`, `index.html:208`, `index.html:216` |
| Compare tables use "✓", "—" and "Add-on" with no text alternative such as "Included" or "Not included". `<th>` cells have no `scope`. | `features.html:179-191` |

### Alt text and icons

- There are no `<img>` tags, so there is no missing alt text.
- Decorative inline SVG icons (trust strip, feature icons) have no `aria-hidden="true"` or `focusable="false"`. Only the sprite container is hidden (`index.html:48`).
- The logo link and the WhatsApp FAB have `aria-label`s. The FAB opens a new tab or app without saying so.

### Labels and controls

| Control | Issue | Where |
|---|---|---|
| Audit form inputs | No `<label>`, placeholder only | `contact.html:111-112` |
| Nav toggle | No `aria-expanded` or `aria-controls`, no Escape to close | `index.html:88`, `main.js:63-67` |
| Collapsed mobile menu | Hidden with `max-height:0; overflow:hidden`, so its links **stay in the tab order while invisible**. Keyboard users tab into links they cannot see (WCAG 2.4.7 and 2.4.11). | `style.css:317-323` |
| FAQ accordion | No `aria-expanded` or `aria-controls`. Collapsed answers stay readable and focusable. | `main.js:129-149` |
| Currency toggle | No `aria-pressed` and no live announcement of the price change | `main.js:152-163` |
| Slider range | `aria-label` present, but no `aria-valuetext` (announces "50" with no meaning) | `index.html:141` |
| Compare table scroller | `overflow-x:auto` container with no `tabindex` or label. Some browsers will not let keyboard users scroll it. | `style.css:219` |

### Focus styles

- Global focus ring: `a`, `button` and `input` get `:focus-visible { outline:3px solid var(--cobalt) }` (`style.css:51`). This is 4.61:1 on paper, which passes.
- **`.btn:focus-visible` overrides this with an amber outline** (`style.css:46`, higher specificity). Amber `#ffb338` on paper `#f5f6f3` is **1.65:1**, which fails the 3:1 non-text contrast check. It affects every button on a light background (nav CTA, hero CTAs).
- `.slider-range` sets `outline:none` (`style.css:138`), but the global `input:focus-visible` rule has higher specificity, so the focus ring still shows.
- The sticky nav (`style.css:54-59`) can cover focused elements when tabbing backwards. There is no `scroll-padding-top` (WCAG 2.4.11).

### Colour contrast (computed with WCAG 2.x formula)

| Pair | Where used | Ratio | Result |
|---|---|---|---|
| `#5b616e` slate on `#f5f6f3` paper | ledes, body p, footer | 5.73:1 | pass |
| slate on `#eceee9` paper-dim | grey sections | 5.32:1 | pass |
| `#2f5fff` cobalt on paper | eyebrows, links | 4.61:1 | pass (barely) |
| **cobalt on `#eceee9` paper-dim** | eyebrows and links in grey sections (`index.html:177`, `index.html:186`, `index.html:231`) | **4.28:1** | **fail** |
| white on `#2f5fff` / mid-gradient `#456fff` / `#5b7fff` | `.btn-primary` gradient | 5.00 / 4.22 / **3.54** | **fails toward the right end** |
| **white 75% on `#2f5fff`** | featured card `.plan-for` and `.plan-note`, 12.5-13 px (`style.css:201`, `style.css:204`) | **3.50:1** | **fail** |
| `#9ba3b8` on ink `#14161f` | dark card notes, CTA band p | 7.15:1 | pass |
| **`#7a8195` placeholder on `#1f222c`** | form placeholders | **4.08:1** | **fail** |
| **input bg `#1f222c` vs band `#14161f`; border `#343848` vs bg** | form field boundary | **1.14:1 / 1.36:1** | **fail** (3:1 non-text). The fields are hard to see. |
| **`#1a9e5c` ✓ on white** | compare table | **3.45:1** | fails as text (passes 3:1 as a graphic) |
| **`#b6bac2` "—" on white** | compare table | **1.95:1** | **fail** |
| **Amber phase of the gradient H1 word "2014."** | hero H1, animated | **1.65:1** on paper | **fail** (large text needs 3:1) |
| **White icon on `#25D366`** | WhatsApp FAB | **1.98:1** | **fail** (3:1 non-text) |
| `#14161f` on amber | pill, `::selection` | 10.10:1 | pass |
| Old-site mock text (`#8a8571` on `#e7e4dc` and others) | slider "before" pane | 2.91–4.11:1 | fail. Acceptable only if the mock is decorative and hidden from AT. |

Script: `node` with the WCAG relative-luminance formula. Alpha colours were blended over their
backgrounds first.

### Keyboard

- No true keyboard trap was found.
- The before/after slider works by keyboard only through the native range input (arrow keys step 1%, Home and End work). The drag handle is not focusable.
- Invisible focus inside the collapsed mobile menu (above) is the main keyboard problem.
- The form success message gives no focus target.

### Tap targets (the brief requires 44 px; WCAG 2.2 AA 2.5.8 requires 24 px)

| Target | Approx. size | Where |
|---|---|---|
| Nav CTA "Get a free audit" | about 41 px tall (inline `padding:10px 20px; font-size:14px`, line-height 1.5) | `index.html:87` |
| Hamburger | 40 × 40 px | `style.css:313-314` |
| Range thumb | 18 px (WebKit only; no `::-moz-range-thumb`, so Firefox shows its default) | `style.css:140-143` |
| Slider grip (touch drag) | 38 px | `style.css:131` |
| Currency buttons | about 32-34 px tall | `style.css:342-344` |
| Footer and breadcrumb links | about 18-20 px tall, 8 px gap | `style.css:299-302`, `style.css:334-335` |
| WhatsApp FAB | 56 px (50 px under 600 px) | `style.css:514-524`. Passes, but may cover content in the bottom-right corner. |
| Mobile menu links | about 49 px | `style.css:324`. Passes. |

### Motion and reduced motion

- CSS override at `style.css:17-20` sets animation and transition duration to 0.01 ms under `prefers-reduced-motion`, but **not `animation-iteration-count`**. The infinite keyframe animations (`gradientShift` 5 s, `blobFloat1` 14 s, `blobFloat2` 17 s, `featuredGlow` 4 s, `pillBounce` 2.4 s) would then cycle every 0.01 ms. This usually shows as jitter or flicker. The common reset also sets `animation-iteration-count:1 !important`. Verify in a browser with reduced motion on.
- `premium-animations.js:10-11` exits early under reduced motion. Good.
- Several things move forever with no pause control: the gradient H1 word, background blobs, the featured price card (CSS glow, plus GSAP float in `premium-animations.js:97-102`, plus the pill bounce). This is a WCAG 2.2.2 (Pause, Stop, Hide) risk for users who have not set reduced motion.
- `body{opacity:0}` until `window.load` (`style.css:368-369`, `main.js:3-9`). `load` waits for fonts and the GSAP CDN. **With JS disabled or failing, the page never appears.** `.reveal` sections also stay at `opacity:0` without JS (`style.css:162`).

### Mobile layout risks (from CSS; verify at 360 px)

- `contact.html:125` sets an inline `grid-template-columns:repeat(3,1fr)`, which beats the responsive rule at `style.css:171`. At 360 px the three contact cards get about 48 px of text width each, and the long email address will overflow and be clipped.
- `.cta-band` keeps 48 px side padding at every width, so the form inputs are clipped (section 4).
- The hero slider frame is 16:9. At 360 px it is about 312 × 175 px, but the mock content (34 px padding, 30 px heading, chips) is taller, so most of it is clipped.
- The nav holds a 189 px-wide logo, the CTA button and the hamburger in 312 px. The CTA text will probably wrap.

---

## 8. Visual identity as it exists

### Tokens (`style.css:1-14`)

| Variable | Value | Role |
|---|---|---|
| `--ink` | `#14161f` | Near-black. Dark cards, logo tile, table headers |
| `--ink-soft` | `#1f222c` | Dark surface (duplicate of `--charcoal`) |
| `--paper` | `#f5f6f3` | Page background (warm off-white) |
| `--paper-dim` | `#eceee9` | Alternate section background |
| `--cobalt` | `#2f5fff` | Primary brand and action colour |
| `--cobalt-dim` | `#e7edff` | Icon tiles, portfolio placeholder |
| `--amber` | `#ffb338` | Accent: pill, arrows, selection, logo square |
| `--slate` | `#5b616e` | Secondary text |
| `--charcoal` | `#1f222c` | Body text |
| `--line` | `#dcded9` | Borders on light |
| `--line-dark` | `#2a2d38` | Borders on dark, range track |
| `--radius` | `14px` | Main card radius |

The tokens are not used consistently. `style.css` contains **39 distinct hard-coded hex colours**
outside the tokens. Examples: `#5b7fff` and `#1d3fc4` (cobalt gradient ends), `#1f2740` (CTA
band end), `#9ba3b8`, `#cfd3de`, `#aab0c0` and `#e9eaf0` (text on dark), `#343848` and `#242736`
(dark borders and chips), `#1a9e5c`, `#b6bac2` and `#fafaf8` (tables), `#25D366` (WhatsApp),
`#4ade80` and `#dcf3e6` (success), plus 12 colours for the old-site mock. HTML inline styles also
hard-code `#ffb338` and `#fff` (for example `index.html:213` and `index.html:274`). Changing a
brand colour is therefore not a one-line edit, which the brief requires.

### Typography

- **Fredoka** (a rounded geometric sans) is used for everything: body, headings, buttons, logo (`style.css:25`, `style.css:30`). Loaded weights are 300, 400, 500, 600 and 700. **300 is never used** (no `font-weight:300` in the CSS).
- **JetBrains Mono** (400 and 500) is used for eyebrows, breadcrumbs, step numbers, pills, footer headings and URL bars.
- The old-site mock uses Georgia, Arial and Courier New on purpose.
- Loading: Google Fonts CSS, render-blocking, `display=swap` (`index.html:16-18`).
- Type scale:
  - Hero h1 `clamp(32px,5.2vw,58px)`, line-height 1.04
  - Page h1 `clamp(30px,4.4vw,46px)`
  - Section h2 `clamp(28px,3.6vw,40px)`
  - CTA h2 `clamp(26px,3.4vw,36px)`
  - Small sizes in many half-pixel steps (11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 18, 19 px). There is no consistent scale.
  - Body text in cards is 13.5 px, which is small for a rounded display face.
- Headings: `letter-spacing:-0.02em`.

### Logo

| File | Description |
|---|---|
| `assets/logo-mark.svg` (100 × 100) | Near-black rounded tile (`#14161f`, rx 22). Amber rounded square top-left (`#ffb338`). Cobalt rounded square bottom-right (`#2f5fff`). An off-white (`#f5f6f3`) diagonal arrow from bottom-left to top-right with an open arrowhead at the top-right. Reads as "old → new / upgrade". |
| `assets/logo-horizontal.svg` (340 × 72) | The same mark at 64 px, plus the wordmark "A&A Creations" (Fredoka 700, 27 px, ink) and the tagline "WEBSITES FOR LOCAL BUSINESS" (Fredoka 500, 12.5 px, slate, letter-spacing 1.5). The text is live `<text>`, not outlined. **The fallback font is `'Comic Sans MS'`** (`logo-horizontal.svg:7-8`). An SVG used as an image cannot load web fonts, so this file renders in Comic Sans wherever it is used standalone. |
| Inline nav copy | `index.html:66-76`. Same artwork with classes for the hover animation. The tagline here is 12 px (the file says 12.5 px), and the fallback font is plain `sans-serif`. |
| Favicon | Data-URI copy of the mark (`index.html:15`) |
| Footer "logo" | Not the logo: an 8 px amber square plus the text "A&A Creations" in inline styles (`index.html:274`) |
| **OG image** | **Different identity**: a serif "&" with an amber-to-violet gradient on a dark rounded tile, a generic Arial-like sans (not Fredoka), dark navy background with blurred amber and navy circles, the text "A&A Creations", "Websites for local business — fixed price, fast turnaround", and a cobalt pill "GET A FREE AUDIT". It does not match the squares-and-arrow mark. |

### Spacing, radius and elevation

- Container: `.wrap` max 1180 px with 24 px side padding (`style.css:37`).
- Sections: 92 px vertical (`.section`), 68 px (`.section-tight`). Section head max 640 px, 44 px bottom margin.
- Grid gaps 20 px (features, pricing, portfolio), 14 px (add-ons), 16 px (trust). Card padding 18–32 px.
- Breakpoints: 900, 820, 600 and 520 px. There are no rules below 520 px for hero, cta-band or slider padding.
- Radii: 14 px (`--radius`, main cards and slider), 12 px (feature cards, add-on chips), 10 px (icon tiles, inputs), 24 px (CTA band), 999 px (buttons, pills, toggle), 20 px (mock chips), 8 px and 4 px (mock details), 50% (grip, FAB).
- Shadows: soft cobalt glows (`rgba(47,95,255,.28–.45)`) on primary buttons and the featured card, and ink shadows on hover.

### Before/after slider

- **Markup** (`index.html:104-143`): `.slider-frame` (16:9, max-height 500 px, dark border, `overflow:hidden`) holds two absolutely positioned panes. `.pane-new` ("after", dark) sits under `.pane-old` ("before", beige, with old-web fonts). `.divider-handle` is a 0-width line with a 38 px round grip and a swap icon. A native `<input type="range" min="0" max="100" value="50">` sits under the frame, with labels "← Before" and "After →".
- **Logic** (`main.js:79-110`): `setSplit(pct)` sets `paneOld.style.clipPath = inset(0 (100-pct)% 0 0)` and `handle.style.left = pct%`, and syncs `range.value`. The range `input` event drives it. Separate `mousedown`/`mousemove`/`mouseup` and `touchstart`/`touchmove`/`touchend` handlers drag from the grip only. Both touch listeners are `passive:true`, so the page can scroll while dragging. There is no `touch-action:none` and no Pointer Events (no pen support). Clicking or tapping the frame does not move the split. The grip pulses 3 times on load (`style.css:495`).
- **Without JS**: the old pane covers the whole frame, so only "before" shows.
- **Accessibility**:
  - Keyboard control exists through the range input, which is good.
  - Missing: `aria-valuetext` (for example "60% old site shown"), hidden mock content, and a large enough thumb.
  - The labels mark the sides (left is before, right is after). But because they sit under a range input they read like directions: moving the thumb toward "After →" actually reveals more of the old site.
  - The Firefox thumb is unstyled.
- The brief keeps this concept and asks for it to be polished, keyboard-accessible and touch-friendly. The current build covers keyboard use partly and touch poorly.

### Animations

| Source | Effect | Lines |
|---|---|---|
| CSS | Body fade-in on `load` | `style.css:368-369` |
| CSS | Scroll progress bar (amber → cobalt, animates `width`) | `style.css:372-376`, `main.js:35-42` |
| CSS | Animated gradient text (cobalt/amber, infinite) | `style.css:379-388` |
| CSS + JS | Two blurred blobs (amber, cobalt) injected into hero and banners, floating forever | `style.css:391-404`, `main.js:45-50` |
| CSS + JS | Cursor spotlight glow in the hero | `style.css:407-412`, `main.js:51-61` |
| CSS | Card lift on hover, price-card hover, featured glow (infinite), pill bounce (infinite) | `style.css:415-436` |
| CSS | Primary button shine sweep | `style.css:439-445` |
| CSS + JS | `.reveal` fade-up and `.reveal-stagger` nth-child delays via IntersectionObserver | `style.css:162-163`, `style.css:448-485`, `main.js:113-126` |
| CSS | Logo hover (squares move apart, arrow grows), nav underline sweep, trust icon bounce, FAB scale | `style.css:488-520` |
| GSAP | Hero entrance timeline (eyebrow → h1 → lede → actions → slider) | `premium-animations.js:16-31` |
| GSAP | Blob parallax on scroll (scrub) | `premium-animations.js:34-48` |
| GSAP | Section-head fade-up | `premium-animations.js:51-60` |
| GSAP | Card-grid stagger with scale 0.97 | `premium-animations.js:63-81` |
| GSAP | "Magnetic" primary buttons | `premium-animations.js:84-94` |
| GSAP | Featured price card floats forever | `premium-animations.js:97-102` |
| GSAP | Nav shrink after 80 px of scroll | `premium-animations.js:105-112` |

Conflicts:
- GSAP and CSS animate the **same properties on the same elements**. Grid children have CSS `transition` on opacity and transform (`style.css:448-453`) while GSAP tweens them. `.btn` has a CSS transform transition and a hover `translateY` while GSAP sets inline transforms. The featured card has a CSS hover transform plus a GSAP infinite float. This usually causes laggy or "rubber-band" motion and makes the hover lift disappear.
- The motion layer is heavy for the brief's "motion with a purpose".

---

## 9. Security and headers

### `netlify.toml`

| Item | State |
|---|---|
| `[build] publish = "."` | The whole folder is published. That probably includes `netlify/functions/**/*.js`, `netlify/functions/package.json` and `netlify.toml` as downloadable static files (function source exposed). Verify with `curl` on a deploy. The rebuild must publish only a build output folder. |
| `functions = "netlify/functions"` | Present |
| Headers set | Only `X-Robots-Tag: noindex, nofollow` on the 9 internal tool pages (`netlify.toml:5-48`) |
| Content-Security-Policy | **Missing** |
| Strict-Transport-Security | **Not set in config.** Whether Netlify adds it by default on this domain is unknown; check with `curl -I`. |
| X-Content-Type-Options | **Missing** |
| Referrer-Policy | **Missing** |
| Permissions-Policy | **Missing** |
| X-Frame-Options / `frame-ancestors` | **Missing**, so the pages can be framed (clickjacking on the form) |
| COOP / CORP | **Missing** |
| Cache-Control for `/assets/*` | Not set. Netlify defaults apply. No fingerprinted file names. |
| Redirects / 404 | No `[[redirects]]` and no `404.html` |
| Internal tools | Publicly reachable static pages, protected only by `noindex` and robots `Disallow`. `robots.txt` lists all of them. Auth is covered in another note. |

### CSP impact of the current markup (if a strict CSP were added today)

| Item | Count / where | CSP effect |
|---|---|---|
| Inline `style="…"` attributes | index 15, features 8, pricing 12, work 6, faq 6, contact 10, privacy 11, terms 9 | Needs `style-src 'unsafe-inline'` unless moved to CSS |
| Inline `<script type="application/ld+json">` | 1 per page | Data block, not executed. CSP does not block it. |
| Inline executable scripts or `on*=` handlers | **none** (checked) | Good |
| JS-set styles (`el.style.*`, GSAP) | `main.js`, `premium-animations.js` | Allowed (CSSOM writes are not blocked by `style-src`) |
| External script | `cdnjs.cloudflare.com` | Needs `script-src https://cdnjs.cloudflare.com` and should have SRI. Better to self-host. |
| External style and font | `fonts.googleapis.com`, `fonts.gstatic.com` | Needs `style-src` and `font-src` entries. Better to self-host. |
| `data:` favicon | every page line 15 | Needs `img-src data:` |
| Form POST | `fetch('/')` | `connect-src 'self'`, `form-action 'self'` |

### `main.js` and `premium-animations.js` risk review

- `innerHTML` is used once, with a **static string** (`main.js:48`). Safe.
- Currency toggle writes `el.textContent` from `data-*` attributes (`main.js:156`). Safe.
- No `eval`, `new Function`, `document.write`, `setTimeout(string)` or `postMessage`. No user input is written to the DOM.
- Real issues:
  - `fetch` success is assumed without checking `res.ok` (`main.js:23`).
  - The wrong contact email is in the error alert (`main.js:29`).
  - There is no timeout and no double-submit guard.
- `main.js:2` is a no-op line (`style.scrollBehavior = style.scrollBehavior`).
- Third-party script trust: GSAP comes from cdnjs with no SRI and runs on every page, including the one with the form (section 5).

---

## 10. KEEP list (carry into the rebuild)

Content and positioning:
1. Core idea and title: "We rebuild the websites you outgrew" (`index.html:6`). The brief names this as the hero idea.
2. Hero headline: "Your website is still stuck in 2014. Let's fix that." (`index.html:96`). Strong and specific.
3. The before/after slider **concept** (`index.html:104-143`). Rebuild it as a labelled illustration with an Indian example business, Pointer Events, `aria-valuetext`, a 44 px handle, and the mock hidden from AT.
4. The six "signs your site is holding you back" (`index.html:163-170`). Good, relatable copy. Remove or source the numbers.
5. The four-step process: Free audit → Fixed quote → Build & review → Launch & support (`index.html:234-239`).
6. CTA hook: "Send us your website (or your competitor's)." (`index.html:263`).
7. Contact headline "Let's fix your website" and "Free, no-obligation audit" (`contact.html:96`, `contact.html:105`).
8. Trust-strip themes: fixed price agreed up front, code ownership (reworded to "on final payment"), mobile-first (`index.html:149-152`).
9. Feature taxonomy: Design & experience / Performance & technical foundation / Growth & visibility (`features.html:105`, `features.html:113`, `features.html:121`).
10. "Not just websites" onboarding services and "Beyond the launch" growth services as service lines (`features.html:133-169`). Prices come from `pricing.html` (other note). The Zomato/Swiggy document handling needs an owner decision first.
11. The package comparison table idea (`features.html:171-197`). Generate it from the single pricing data file so Home, Features and Pricing can never disagree again.
12. "Want your business featured here next?" (`work.html:117`). This is the seed for the honest empty Work page.
13. Footer note "Prices shown in INR. Approx. USD conversions for reference only." and the INR-first approach.

Contact and conversion:
14. The correct email and phone everywhere except `main.js:29`. The WhatsApp FAB with its prefilled audit message (`index.html:309`) matches the brief exactly.
15. Netlify Forms honeypot (`contact.html:110`) as one layer of spam defence, behind a server-side function.

Brand and design:
16. Palette: ink `#14161f`, paper `#f5f6f3`, cobalt `#2f5fff`, amber `#ffb338`, slate `#5b616e`. Distinct and already used across the logo, favicon and UI. Fix the contrast problems (amber is for accents and dark backgrounds only, never for focus rings or text on light).
17. Logo mark concept: two squares plus an up-right arrow meaning "upgrade". Outline the wordmark text, remove the Comic Sans fallback, and redo the OG image so it uses this mark.
18. The JetBrains Mono eyebrow and label style, and the dark price cards with a cobalt featured card.
19. Motion ideas worth keeping in a lighter form: hero entrance, scroll reveal, card hover lift, logo hover micro-interaction. All of it must sit behind `prefers-reduced-motion` and not hide content without JS.

SEO and config:
20. Unique per-page titles and descriptions, canonicals, OG tags, LocalBusiness JSON-LD with the correct phone and email, sitemap of public pages, and noindex on internal tools. Keep these patterns, generate them from one config, add FAQPage JSON-LD and a 1200 × 630 OG image.
