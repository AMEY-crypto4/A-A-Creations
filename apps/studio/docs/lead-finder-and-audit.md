# Find leads and Website audit

Two Studio tools that work together: **Find leads** lists local businesses by category and area, and
**Website audit** checks a business's home page and turns the problems into a plain-English report and a
WhatsApp message.

## Find leads (sidebar: Work > Find leads, `#/finder`)

1. Pick **What** (one of 13 categories, for example Jewellers or Clinics & doctors).
2. Pick **Search around**:
   - **A place name** ("Zaveri Bazaar, Mumbai"). Studio looks it up with OpenStreetMap Nominatim, limited
     to India.
   - **A map point** (latitude and longitude, for example copied from a map app).
3. Pick a **Radius** from 0.5 to 5 km, then **Search**.
4. The table shows name, kind, address, phone, website, whether the business has a website, and whether it
   is **already a lead or client** (matched by source id, phone, website host, or name plus area).
5. Tick **Only businesses without a website** to see the best prospects. Tick **Hide existing leads and
   clients** to see only new ones.
6. Select rows and press **Add N leads**. Each lead gets status New, the industry for the category, tags
   (the category, plus `no-website` when there is none) and the source id in `source_ref`. Rows that are
   already a lead or client cannot be selected, so no duplicates are created.
7. After adding, **Audit N websites** queues a website audit for every new lead that has a website.

Searches are kept 30 days under **Recent searches** and then deleted. The same search within 24 hours
reuses the saved results instead of asking the source again; tick **Search again** to force a fresh one.

### Sources

| Source | When | Cost | What is saved with a lead |
| --- | --- | --- | --- |
| OpenStreetMap (Nominatim for place names, Overpass for businesses) | Always; the default | Free, no account | Name, phone, email, website, address and city as mapped, and a note "© OpenStreetMap contributors, ODbL" |
| Google Places API (New), Text Search | Only when `GOOGLE_PLACES_API_KEY` is set | Paid per request after Google's free usage (see below) | Name, the Google `place_id`, your area text, industry and tags only. Phone, website and address are shown in the results but **not** copied to the lead; open the Maps listing from the link in the lead notes |

OpenStreetMap is mapped by volunteers. Coverage in Indian markets varies: many small shops are missing or
have no phone. Google usually has more listings.

**Owner decision (Google):** the brief says to keep only the `place_id` and your own notes from Google
long-term. Studio also keeps the business **name** on the lead, because a lead without a name cannot be
worked. If you want the stricter rule, delete the name after first contact or ask for a change.

### Attribution

Wherever OpenStreetMap results are shown, the page shows "Map data © OpenStreetMap contributors (ODbL)"
with a link to https://www.openstreetmap.org/copyright. Leads added from OpenStreetMap carry the same
credit in their notes. Google results show "Results from Google Maps".

### Limits and polite use

- At most **200 results** per search (the page says when more exist: use a smaller radius).
- Nominatim: at most **one request per second**, and place names are saved for 30 days so repeat searches
  do not ask again.
- Every request identifies Studio as `AAStudio/1.0 (local lead finder)`.
- Overpass is a shared volunteer service. Do not run large searches in a loop. If it is busy, Studio says
  so; try again in a minute.

### Turning on Google Places (optional)

1. In Google Cloud Console, create a project, turn on billing, and enable **Places API (New)**.
2. Create an API key. Restrict it to **Places API (New)** and to your PC's public IP address.
3. Set a daily quota on the API (for example 100 requests a day) so a mistake cannot run up a bill.
4. Put the key in `apps/studio/.env` as `GOOGLE_PLACES_API_KEY=...` and restart Studio.

The key stays on this PC: Studio sends it to Google in a request header and never to the browser, logs or
exports. Each Google search is one Text Search request for up to 20 places.

**Cost (unverified, check before turning it on):** Google charges per Text Search request. Asking for phone
numbers and websites, as Studio does, puts requests in a higher-priced tier, and Google gives a monthly
amount of free usage per tier. Check the current figures on Google's Maps Platform pricing page before you
add the key.

## Website audit (sidebar: Tools > Website audit, `#/tools/audit`)

- **Check one website:** type an address and press **Run audit**. The report opens when it is ready
  (usually under 20 seconds).
- **Check your leads' websites:** tick open leads that have a website and press **Audit N websites**. Up to
  3 run at a time. The page shows progress, and the queue keeps running if you open other pages. A queue
  cut short by closing Studio resumes the next time Studio starts and the audit page or a lead is opened.
- **On a lead:** the **Website audit** card shows the latest score and has **Audit website** / **Check
  again**.

The report gives a score from 0 to 100 (80+ Good, 50-79 Needs work, below 50 Poor), a score for each
group (Speed, Mobile, Google, Trust, Contact), and each problem with **What this costs you** and **How we'd
fix it**. It also has:

- a ready **WhatsApp message** with the top three problems (it adds "Reply STOP" if you have never
  contacted the lead), with **Open WhatsApp**, **Copy text**, **Mark audit sent** (moves the lead to
  Audit sent and logs it) and **Log contact** (counts the message as a contact and sets the follow-up);
- **Print / PDF**: an A4 report to save as PDF and send.

For a lead, each finished audit saves the score on the lead and adds "Website audited: N/100" to its
timeline.

### What is checked

HTTPS and the http-to-https redirect, response time, page weight, compression, redirect count, title,
meta description, one main heading, mobile viewport, outdated layout technology (frames, Flash, table
layouts), social preview (Open Graph), LocalBusiness structured data, "noindex", favicon, image
descriptions (alt text), WhatsApp and click-to-call links, a visible phone or email, a Google Maps link,
the HSTS, Content-Security-Policy and X-Content-Type-Options headers, insecure (http) files on an https
page, a free website-builder address, robots.txt, sitemap.xml and a stale copyright year.

Speed figures are a single measurement from this PC and a rough guide, not a lab test.

### Safety rules (cannot be switched off)

- Only `http` and `https` addresses on ports 80 and 443.
- The domain is looked up first and refused if any address is private, loopback, link-local, CGNAT,
  multicast or reserved (IPv4 and IPv6, including IPv4-mapped IPv6). The connection goes to the checked
  address only.
- Every redirect is checked the same way, at most 5.
- 10 second timeout, 2 MB page cap, no cookies or passwords sent, a generic User-Agent.
- robots.txt is read first. If it disallows the page for our robot, the audit stops and says so.
- Only the home page, robots.txt, the sitemap and the favicon are read. Page content is never stored, only
  the findings.

`STUDIO_AUDIT_TEST_ALLOW` exists for automated tests only (it lets the audit reach exact `127.0.0.1:port`
or `[::1]:port` addresses of a local stub site). Never set it on the real Studio.

## Data kept

See `docs/DATA-MAP.md` §3f: `finder_searches`, `finder_results` and `finder_geocodes` are deleted after 30
days; `site_audits` keep the address, score and findings with the lead.
