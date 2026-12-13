# Site generator

Build a client's website with a WhatsApp catalogue from a spec, preview it safely inside Studio, and hand
over a zip the client deploys on their own Netlify account. Sidebar: Tools > Site generator (`#/tools/sitegen`).
The generator itself is `@aa/sitegen` (see `packages/sitegen/README.md`); this tool edits and stores its spec.

## Start a website

1. On a client page press **New website** (or Tools > Site generator > **New website**).
2. Pick the client, optionally the project (one website per project), and a template:
   - **Jeweller**, **Clinic** or **Shop** start from the matching demo site: industry, colours, tagline,
     hours, services, FAQ and example catalogue items. The demo's about text, team, testimonials, gallery,
     map link and SEO are left out, because they describe a fictional business.
   - **Blank** uses neutral defaults for the industry you choose.
3. The client's name, phone (as Call number and WhatsApp number with 91 first), email and city are filled in.

Example text from the template stays until you replace it; the checklist lists anything left over.

## Edit

| Tab | What |
|---|---|
| Business | Name, tagline, slug, phone, WhatsApp (with a "Test this number" link), email, address, city, Google Maps link (no embedded map), hours, confirmed trust points |
| About and services | About, services, team, testimonials (**real reviews only, with permission; never written or reworded**), FAQ |
| Catalogue | On/off, item label, price mode, button text ("Ask on WhatsApp"), categories, CSV import/export, items with photo, alt text, badge, stock |
| Logo and photos | Logo (from the client's brand kit when one exists, otherwise upload SVG or PNG), gallery with descriptions, every uploaded photo with delete |
| Colours | Main and accent colours, style; readability checks from the generator's own palette (ratio per text/background pair, 4.5:1 needed) |
| Search and privacy | Home page title, description, local search phrases, final web address, privacy-notice name, contact email and grievance officer |
| Preview and launch | Build a preview (phone 375, tablet 768, desktop 1280 px), the build report and the pre-launch checklist |
| Details and history | Website name, linked project, delete; the last 20 saved versions with restore |

**Save** keeps a version. An incomplete draft can be saved (nothing is lost), but preview and zip need a
valid spec; the errors are listed at the top and next to each field. If the same website was saved in another
tab, Studio refuses to overwrite it and offers to load the latest version.

### Catalogue CSV

Columns: `code, name, category, price, mrp, description, image, badge, in_stock`, plus the industry's
attributes (for example `metal, purity, weight` for jewellers). **Blank template** downloads them with example
rows; **Export CSV** downloads the current items. **Import CSV** lists every bad row with its row number (good
rows still import) and photos named in the file that are not uploaded yet, then you choose **Replace all
items** or **Add to current items**. Cells starting with `=`, `+`, `-` or `@` are neutralised on export.

### Photos

JPEG, PNG or WebP up to 5 MB (logos may also be SVG up to 512 KB). The server checks the real file type (not
the name), refuses fakes, and removes EXIF, XMP and text metadata, including GPS location and camera details
(JPEG keeps only the rotation flag). Files are stored in `<STUDIO_DATA_DIR>/sites/<site id>/images/`, never
in the repository. SVGs with scripts, event handlers, external references or `foreignObject` are refused.

## Preview

The preview is built from the last saved version and served at `/preview/<site id>/<token>/`. The token is
random, bound to your Studio session (it stops working when you sign out or the session expires) and kept in
memory only (at most 8 builds). Each response carries the generated site's own strict CSP plus `sandbox`, and
the frame is `<iframe sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox">` without
`allow-same-origin`, so the site runs in an opaque origin and cannot read Studio's cookies, storage or API.
Studio's own CSP is unchanged (it already allows `frame-src 'self'`).

## Pre-launch checklist

Valid spec, privacy notice details, a working contact (phone or WhatsApp), WhatsApp number matches the client
record, alt text on every photo, unique page titles, no template or placeholder text left, title and
description set, final web address set, and page weight (home page under 1 MB is good, 2 MB is the limit;
photos over 400 KB are flagged). Items marked "Not checked" need a preview build first.

## Hand over

**Download zip** saves first if needed, builds the site and adds `HANDOVER.md`: how to deploy with Netlify
Drop on the client's own Netlify account, how to update the catalogue CSV and redeploy, what the privacy page
covers, and who to call (A&A's details from `content/business.json`). With a final `https://` web address the
build is a launch build (sitemap, indexable); without one it is a preview build marked `noindex`, and
HANDOVER.md says so.

## Data and retention

See `docs/DATA-MAP.md` (3l, `RT-SITE`): specs, versions and photos are kept for the client relationship plus
one year, deleted with the client, on a verified erasure request (also when the client record itself is kept
for tax), or with **Delete website**. Photo folders are removed as soon as the site goes. Every save,
restore, upload, delete and zip download is in the audit log (field names only, no values).

## Owner to do

- Fill each client's real privacy-notice contact and confirm testimonials and trust points with the client.
