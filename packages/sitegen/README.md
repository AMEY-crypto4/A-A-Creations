# @aa/sitegen

Turns one `ClientSiteSpec` (JSON) into a complete static website with a WhatsApp catalogue:
home page, catalogue, privacy notice and 404, plus CSS, one small script, placeholder art,
fonts, favicon, hosting headers and a handover README. No framework and no runtime services.
The output is plain files you can put on Netlify, Cloudflare Pages or any static host.

```
npm run sitegen -- client.json                       # -> studio-data/sites/<slug>/
npm run sitegen -- client.json --out dist/site --zip # also writes dist/site.zip
npm run sitegen -- client.json --mode production     # needs seo.siteUrl (https)
npm run demos                                        # rebuilds apps/site/public/demos/*
```

CLI options: `--out <dir>`, `--zip`, `--mode preview|production`, `--assets <dir>` (the folder
image paths are relative to; default: the spec's folder), `--clean` (empty a non-empty custom
`--out` first; the default folder is always replaced). Exit codes: 0 ok, 1 invalid spec or
build error, 2 bad command line. The CLI refuses to empty `/`, your home folder, the repo, the
current folder, the spec folder or the assets folder (or any folder that contains them).

## API

```ts
import {
  validateSpec, generateSite, generateSiteWithReport, writeSite, zipSite,
  parseCatalogueCsv, catalogueCsvTemplate, catalogueToCsv, defaultSpec, CSP_HEADER
} from '@aa/sitegen';

const v = validateSpec(json);               // { ok: true, spec, warnings } | { ok: false, errors }
const files = await generateSite(spec, {    // GeneratedFile[] = { path, content: string | Uint8Array }[]
  assetsDir: 'clients/sharma',              // where images/... in the spec live
  mode: 'preview',                          // or 'production'
  onWarning: (w) => console.warn(w),        // optional: missing images, adjusted values
  now: new Date()                           // optional: fixed date for reproducible builds
});
await writeSite(files, 'out/sharma');       // refuses (and writes nothing) if any path could escape
const zip = zipSite(files);                 // Uint8Array, a ready-to-upload .zip

const { items, errors } = parseCatalogueCsv(csvText);  // errors carry spreadsheet row numbers
const template = catalogueCsvTemplate('jewellers');    // header + 2 example rows
const spec = defaultSpec('clinics', 'Neem Tree Clinic'); // a valid starting point per industry
```

`generateSiteWithReport` returns `{ files, warnings }`. `generateSite` throws
`Invalid site spec:\n- ...` with every problem listed when the spec does not validate.

### Modes

| Mode | Robots | Needs | Extra files |
| --- | --- | --- | --- |
| `preview` (default) | `noindex` on every page | nothing | none |
| `production` | indexable (404 stays `noindex`) | `seo.siteUrl` starting with `https://` | `sitemap.xml`, `robots.txt`, canonical links |
| any mode with `"demo": true` | always `noindex` | nothing | banner "Demo website for a fictional business, built by A&A Creations." and a `[Demo]` line at the top of every WhatsApp message |

A production build without `seo.siteUrl` (or with an `http://` URL) throws. Preview builds
have no meta CSP so the Studio can show them in a sandboxed frame; production and demo pages
carry a `<meta http-equiv="Content-Security-Policy">` as well as the `_headers` file.

## Spec reference

The contract is `ClientSiteSpec` in `packages/core/src/types.ts`. Everything except `version`,
`slug`, `industry`, `business.name` and `theme` is optional, and sections with no content are
left out of the page (no empty headings, no invented content).

| Field | Notes |
| --- | --- |
| `version` | Always `1`. |
| `slug` | Lowercase letters, digits and single hyphens. Used for the output folder and the basket storage key. |
| `demo` | `true` for fictional demo sites (banner, `noindex`, demo WhatsApp prefix). |
| `industry` | An id from `content/industries.json`: `jewellers`, `clinics`, `shops`, `restaurants`, `salons`, `home-services`, `professional-services`, `education`. Picks the copy, schema.org type, default style, placeholder art and catalogue labels. |
| `business.name` | Required. Max 120 characters. |
| `business.tagline` | Hero heading. Falls back to the industry default. |
| `business.about` | About section. Blank lines split paragraphs. |
| `business.phoneE164` / `phoneDisplay` | `+919800000000` and how it should read. Enables Call buttons and `tel:` links. |
| `business.whatsapp` | Digits with country code. `+91 98...` is normalised with a warning. Enables every WhatsApp button and the enquiry basket. |
| `business.email`, `address`, `city`, `mapsUrl` | Contact panel. Without `mapsUrl` the Directions link searches Google Maps for the address and city. |
| `business.hours` | `[{ days, time }]`, shown as a table and in the quick facts strip. |
| `business.trustPoints` | Only facts the client confirmed (for example "BIS hallmarked jewellery"). Never filled in by the generator. |
| `business.logo` | Optional logo in the assets folder (e.g. `images/logo.svg`, PNG/JPEG/WebP/SVG). Shown in the header instead of the monogram and used as the JSON-LD `logo`. |
| `theme.primary` / `theme.accent` | Hex colours. The generator derives every other colour and adjusts them until text reaches WCAG AA (4.5:1) on its background. |
| `theme.style` | `classic` (system serif, deep hero, tracked capitals), `modern` (Bricolage Grotesque + Instrument Sans) or `warm` (rounded, soft panels). Default per industry. |
| `sections.services` | `[{ title, description }]`. |
| `sections.team` | `[{ name, role, bio?, image? }]`. Without an image a monogram is shown. |
| `sections.gallery` | `[{ image, alt }]`. The first image is also used as `og:image` in production. |
| `sections.testimonials` | Real client-provided reviews only. Omitted when empty. |
| `sections.faq` | `[{ q, a }]`, rendered as `<details>`. |
| `catalogue.enabled` / `items` | The catalogue page exists only when enabled and there is at least one item. |
| `catalogue.itemLabel` | Singular word for items ("design", "service", "product"). |
| `catalogue.askLabel` | Optional text of the per-item WhatsApp button (max 30), e.g. "Ask on WhatsApp". Defaults to the industry wording. |
| `catalogue.priceMode` | `shown` (prices everywhere), `on-request` (prices never leave the generator, not even in data attributes or `catalogue.csv`) or `optional` (shown where an item has one). |
| `catalogue.categories` | Display order of categories. Categories not listed follow in order of appearance. |
| `items[].code` | Unique (case-insensitive), letters, digits, `- _ .`, max 24. Sent in every enquiry. |
| `items[].price` / `mrp` | Whole rupees. `mrp` is shown crossed out only when higher than `price`. |
| `items[].image` | Relative path inside the assets folder, e.g. `images/rg-104.jpg`. Missing or invalid images fall back to a generated placeholder with a warning. |
| `items[].attrs` | Free-form details (`{ "metal": "Gold", "purity": "22K" }`). Shown on cards and in the detail view. An attribute with 2 to 12 repeating values becomes a filter (max 4 filters). |
| `items[].badge`, `inStock`, `description`, `imageAlt` | As named. `inStock: false` shows "Out of stock". |
| `seo.siteUrl` | Final public address. Required for production. |
| `seo.description` | Meta description and hero lead. |
| `seo.title` | Optional home page title (max 70). Defaults to name, industry and city. Other pages keep their own titles. |
| `seo.keywords` | Optional local search phrases (up to 10, max 60 each), output as meta keywords and JSON-LD `keywords`. |
| `privacy.fiduciaryName`, `contactEmail`, `grievanceOfficer` | Used in the privacy notice. Default to the business name and email. |

Example (trimmed from `demos/jeweller.json`):

```json
{
  "version": 1,
  "slug": "jeweller",
  "demo": true,
  "industry": "jewellers",
  "business": {
    "name": "Saanjh Fine Jewellery",
    "tagline": "Jewellery for the moments you keep forever",
    "phoneE164": "+918454021541",
    "phoneDisplay": "+91 84540 21541",
    "whatsapp": "918454021541",
    "address": "L.T. Road, Borivali West",
    "city": "Mumbai",
    "hours": [{ "days": "Monday to Saturday", "time": "10:30 am to 8:30 pm" }]
  },
  "theme": { "primary": "#6b1d2f", "accent": "#b8913a", "style": "classic" },
  "sections": { "services": [{ "title": "Bridal consultations", "description": "Book a quiet slot to see bridal sets with your family." }] },
  "catalogue": {
    "enabled": true,
    "itemLabel": "design",
    "priceMode": "on-request",
    "items": [
      { "code": "RG-101", "name": "Floral solitaire ring", "category": "Rings", "badge": "New",
        "attrs": { "metal": "Gold", "purity": "22K", "weight": "3.8 g", "stone": "Cubic zirconia" } }
    ]
  },
  "seo": { "description": "Gold, diamond and silver jewellery in Borivali West, Mumbai. Browse 24 designs with weight and purity, then send your enquiry list on WhatsApp." }
}
```

## Catalogue CSV

Columns (header names are case-insensitive, any order):

| Column | Required | Notes |
| --- | --- | --- |
| `code` | yes | Unique, e.g. `RG-104`. Aliases: `sku`, `design code`. |
| `name` | yes | Alias: `title`. |
| `category` | yes | |
| `price` | no | `1250`, `1,250`, `₹1,250`, `Rs. 1250` and `INR 1250` all work. Empty = no price (shown as "price on request"). |
| `mrp` | no | Must be higher than `price`. |
| `description` | no | Line breaks are fine inside quotes. |
| `image` | no | `rg-104.jpg` means `images/rg-104.jpg`. Aliases: `photo`, `picture`. |
| `badge` | no | Max 24 characters ("New", "Offer"). |
| `in_stock` | no | `yes` / `no` (also `y`, `n`, `true`, `false`, `1`, `0`, `available`, `sold out`). Aliases: `in stock`, `stock`. |
| anything else | no | Becomes an attribute (`metal`, `purity`, `size`...), max 12 extra columns. |

Handles a UTF-8 BOM (Excel), CRLF or LF line ends, quoted cells with commas, quotes (`""`)
and line breaks, and blank rows. Limits: 1000 items, 40 columns, 2000 characters per cell.
Errors name the spreadsheet row ("Row 7: price "abc" is not a number"); rows with errors are
skipped and the rest are returned, so the Studio can show both. `catalogueToCsv` writes the
same format with formula-like cells (`=`, `+`, `-`, `@`) guarded for Excel, and the generated
site includes `catalogue.csv` for the client (without prices in on-request mode).

## How it is built

| File | Role |
| --- | --- |
| `src/validate.ts` | `validateSpec`: limits, formats, path safety, normalised copy, warnings. |
| `src/generate.ts` | Orchestrates one build: palette, fonts, CSS, pages, images, hosting files. |
| `src/render.ts` | Page templates. Every value goes through the escaping `html` tag (`src/html.ts`). |
| `src/presets.ts` | Per-industry copy, schema.org type, basket on/off, WhatsApp wording, placeholder rules. |
| `src/theme.ts` | Colour maths: palette from two brand colours with WCAG AA contrast guaranteed. |
| `src/svg.ts` | Placeholder art (jewellery by metal and stone, clinic and shop objects), hero art, favicon. |
| `src/client/` | `base.css`, `style-*.css` and `site.js` (vanilla, about 5 KB gzipped). |
| `src/assets.ts`, `src/paths.ts`, `src/output.ts` | Image copying, path rules, `writeSite`, `zipSite`. |
| `src/csv.ts` | CSV parser, template and export. |
| `src/cli.ts`, `src/build-demos.ts` | Command-line entry points. |
| `scripts/serve.ts` | Static server with the production CSP, used by the e2e tests (port 4330). |

### Adding a vertical

1. Add the industry to `content/industries.json` (owned by `@aa/core`): `id`, `singular`,
   and `catalogue` (`itemLabel`, `categories`, `attributes`, `priceMode`).
2. Add a preset in `src/presets.ts`: schema.org type, default style and colours, section
   titles, `basket` (turn it off if a list of picks could reveal sensitive data, as for
   clinics), WhatsApp wording, and `placeholderRules` mapping category or item names to a
   placeholder kind.
3. If no existing placeholder fits, draw one in `src/svg.ts` (`drawObject`, 400x400 grid,
   palette colours only) and add it to `PlaceholderKind`.
4. Add example rows in `EXAMPLES` in `src/csv.ts` so the CSV template makes sense.
5. Run `npx vitest run packages/sitegen`: the tests check that `defaultSpec` and the CSV
   template validate for every industry.

### Adding a style

1. Add the id to `STYLES` in `src/theme.ts` and its neutrals (paper, ink) in `NEUTRALS`.
2. Create `src/client/style-<id>.css`: set the font stacks, radii and any decoration on top of
   `base.css`. Use the CSS custom properties from the palette, never fixed colours for text.
3. If it uses web fonts, add them in `fontBundle()` in `src/static.ts` (only OFL fonts from
   `@fontsource-variable`, copied with their licence).
4. Add the id to the `theme.style` union in `@aa/core` (ask the core owner) and run the
   palette contrast test, which covers every style.

## Security notes

- **Escaping.** All text from the spec is HTML-escaped by the `html` tagged template; there is
  no way to inject raw markup from a spec. JSON-LD goes through `safeJsonLd` (escapes `<`,
  `>`, `&`, U+2028/2029), so a business name cannot close the script element.
- **Strict CSP.** `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self';
  font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. Pages contain
  no inline scripts (apart from JSON-LD data), no `style=` attributes and no `on*=` handlers;
  the unit tests and the browser tests (which serve the CSP and listen for violations) check this.
  `_headers` and `netlify.toml` also send `nosniff`, a strict referrer policy and a
  restrictive permissions policy. HSTS is left to the host.
- **Paths.** Image paths must be relative, inside the assets folder, with an image extension;
  `..`, absolute paths, drive letters, backslashes and URL schemes are rejected. Copying
  re-checks with `realpath`, so a symlink cannot point outside the assets folder. `writeSite`
  and `zipSite` validate every output path before writing anything.
- **Images.** Only files the spec references are copied (never the whole folder), max 5 MB,
  and the first bytes must match the extension. SVGs with scripts, event handlers,
  `foreignObject`, entities or external references are refused.
- **Links.** Maps links must be `http(s)`; WhatsApp and phone links are built from digits only.
  External links use `rel="noopener"`.
- **No tracking.** No analytics, cookies, third-party fonts or embeds. The only stored data is
  the enquiry list in the visitor's own `localStorage`, and the site works if storage is blocked.

## Privacy (DPDP Act 2023)

The generated `privacy.html` names the **client as the Data Fiduciary** for visitor data and
**A&A Creations as a processor** that builds and maintains the site. It explains what the site
does and does not collect: no forms and no accounts; the enquiry list stays in the visitor's
browser until they choose to send it on WhatsApp (Meta's terms then apply); map links open
Google Maps; the host keeps standard server logs. It lists the visitor's rights (a summary of
their data, correction, completion and erasure, nomination, complaints) and the Data
Protection Board of India, and uses `privacy.contactEmail` / `grievanceOfficer` when given.

Clinic sites have no enquiry basket (a list of chosen services could reveal health
information), their appointment message asks only for a name and a preferred time, and the
catalogue and home page say clearly not to send symptoms, reports or other medical details
on WhatsApp, with "call 112" for emergencies.

The notice is a sensible default, not legal advice: the client should confirm it, especially
if they add forms, payments or analytics later.

## Tests

```
npx vitest run packages/sitegen                 # unit tests
npx playwright test -c tests/e2e/demos.config.ts  # builds the demos, serves them on 127.0.0.1:4330
```

The browser suite checks each demo at 360 px and 1280 px (no console errors or CSP
violations, no horizontal scroll, no serious or critical axe issues), the jeweller enquiry
basket message against `basketMessage()` from `@aa/core`, filters and search, the shop basket
total, the clinic rules, blocked `localStorage` and the catalogue with JavaScript turned off.
Screenshots are written to `test-results/demos/`.
