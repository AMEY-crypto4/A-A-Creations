# Logo & brand kit, QR codes and message templates

Three tools under **Tools** in Studio. Everything runs on this computer: logos and QR codes are drawn in the
browser, nothing is sent to an outside service, and no fonts or scripts are loaded from the internet.

## Logo & brand kit (`#/tools/logo`)

1. Pick a client (the name and industry fill in) or type a business name. Add a tagline if they have one.
2. **Make logo options** shows twelve starting points: wordmarks, emblem + name lockups, stacked logos, a
   round seal and a monogram, in colours and fonts suited to the industry (jewellers: maroon, emerald or ink with
   gold; clinics: teal, blue or green on white; shops: bright colours).
3. Open one and change anything: name and tagline fonts, capitals or as typed, letter spacing, layout, icon or
   initials, frame, ornament and the five colours. Palette presets are shown for the industry.
4. The contrast checks use the same WCAG maths as the site generator. Text should reach 4.5:1 and marks 3:1.
   **Fix contrast** darkens or lightens the colours that fail.
5. Five versions are made automatically: **full colour**, **one colour** (cut-outs, for stamps and engraving),
   **reversed** (on the dark colour), a **square avatar** (640 x 640, for WhatsApp Business and Instagram) and
   a **favicon** (32, 180 and 512 px in the kit).
6. Download the version you are looking at as **SVG** or **PNG** (1x, 2x or 4x), or the **brand kit (.zip)**:
   every version as SVG and PNG, the favicons, `colours.txt` (hex and RGB, plus the website colours the site
   generator would use), a one-page `brand-guide.html` (versions, colours, fonts and licences, do and don't) and
   `README.txt`.
7. **Save brand kit** stores the settings and the drawn SVG in Studio, linked to the client. Saved kits are listed
   on the page and open at `#/tools/logo/<id>`. The site generator offers "Use the brand kit logo" for a client
   with a saved kit (`GET /api/brand-kits?client=<id>`), and the QR tool can put the kit's avatar in the middle of
   a code.

### How the text is drawn, and font licences

Logo text is turned into outlines (shapes), so the files look the same everywhere and nobody has to install a
font. The outlines come from fonts already bundled with Studio, all under the
[SIL Open Font License 1.1](https://openfontlicense.org), which allows commercial use including logos:

| Font | Used as | Source |
|---|---|---|
| Inter (Display Light, Semibold, Black) | Clean and modern names, taglines | https://github.com/rsms/inter |
| Bricolage Grotesque (Light, Bold, Condensed) | Characterful names | https://github.com/ateliertriay/bricolage |
| Instrument Sans (Medium, Condensed Bold) | Friendly names, compact lockups | https://github.com/Instrument/instrument-sans |
| JetBrains Mono (Medium) | Technical or quirky taglines | https://github.com/JetBrains/JetBrainsMono |

The outlines are generated once by `node apps/studio/scripts/build-logo-fonts.ts` into
`apps/studio/shared/logo/font-data.ts` (Latin letters, digits and common punctuation). The script reads the
`@fontsource-variable/*` packages and uses `fontkitten`, which is already installed as part of Astro; it is a
development step only, so run it again only if the font list changes. Characters outside that set (for example
Devanagari, or the rupee sign) cannot be drawn: the editor says which characters, and the server refuses them.

There is no serif font yet. A traditional serif (for example Cormorant or Playfair Display, both OFL) would suit
some jewellers; adding one means adding its font package and running the script again.

## QR codes (`#/tools/qr`)

Types: **URL**, **WhatsApp** (wa.me link with an optional typed message), **UPI payment**, **Google review**,
**phone**, **contact card** (vCard 3.0), **Wi-Fi** and **plain text**.

- Options: error correction (L, M, Q, H), code and background colours, quiet zone, PNG size (1024 to 4096 px), a
  centre logo from a saved brand kit (error correction is then forced to H) and a caption band such as "Scan to
  pay" or "Scan for our catalogue".
- Colours are checked before any download: the code must be darker than the background with at least 4.5:1
  contrast. Light-on-dark codes are refused because many phone cameras cannot read them.
- Downloads: PNG, SVG, an **A4 table tent** (fold across the dashed line; both faces read) and an **A6 card**.
  The sheets are SVG files sized in millimetres: open them in a browser and print at 100% (no "fit to page").
- **Save** keeps the code with its settings (optionally for a client and with a label such as "Counter"), so
  **Regenerate** can make it again later. Saved codes can hold personal data (a vCard, a Wi-Fi password), so
  save only what is worth keeping. The newest 200 are kept.
- An empty WhatsApp number uses the business WhatsApp number from the Business profile (`content/business.json`,
  through the catalog API). Nothing else is prefilled.

### UPI notes

- The code holds `upi://pay?pa=<UPI ID>&pn=<payee name>&am=<amount>&cu=INR&tn=<note>`. The amount and note are
  optional; without an amount the payer types it.
- The UPI ID is checked for the usual `name@bank` shape only. Studio cannot check that it exists or who owns it:
  **pay ₹1 to it from a phone before printing**, and confirm the name the app shows matches the payee.
- Use the payee name registered with the bank, so the payer sees a name they recognise.
- A static code like this is fine for a shop counter. Payment confirmation still comes from the bank or the UPI
  app, not from Studio.

## Message templates (`#/tools/templates`)

A library of WhatsApp messages, emails, Google review replies and Google Business posts: first contact,
follow-ups 1 to 3, audit sent, quote sent and check-in, payment reminder and thank-you, review request and
replies, festive greetings (Diwali, New Year, and Akshaya Tritiya and Dhanteras texts a jeweller can send to their
own customers), opt-in and opt-out confirmations and a referral request. A few have Hindi or Marathi versions,
marked **draft**: read and correct the wording before using them.

- Pick a template, then a lead or client under **Send to**. `{{contact.name}}`, `{{contact.business}}`,
  `{{owner.name}}`, `{{quote.total}}`, `{{invoice.balance}}` and the other listed fields fill in from Studio
  (`{{lead.*}}` and `{{client.*}}` work too). Anything else in braces, like `{{issue}}`, becomes a box to type in.
- **Copy**, **Open in WhatsApp** (wa.me with the text) or **Open email** (your email app with subject and
  body). Nothing is sent from Studio, and filled messages are not stored.
- Add, edit, duplicate and archive templates. Built-in templates can be reset to the original text, one at a time
  or all together (**Reset built-in**); your own templates are never touched by a reset.

### WhatsApp rules

- **Opt-in only.** Marketing templates are switched off for WhatsApp when the lead or client has no recorded
  WhatsApp opt-in, is marked do-not-contact or has withdrawn marketing consent. Record the opt-in on the lead
  (for example when logging a visit where they agreed, or when they messaged first).
- **Service messages** (a quote they asked for, an invoice, a payment reminder, delivery) stay available for
  clients; Studio warns if the client is marked do-not-contact so you keep it to what the work needs.
- **No bulk blasts.** Studio opens one chat at a time on purpose. Do not paste the same marketing message to
  many numbers: WhatsApp restricts accounts that are reported or blocked, and unsolicited messages break the
  promises in the privacy notice.
- Every first message says who you are and how to stop (reply STOP). Honour it the same day: mark the lead
  do-not-contact.

## API and data

All routes need a signed-in session; changes need the `X-Studio: 1` header and are written to the audit log
(ids and types only, never names, numbers or message text).

| Route | Purpose |
|---|---|
| `GET /api/brand-kits?client=` · `GET /api/brand-kits/:id` · `GET /api/brand-kits/:id/svg?variant=` | List, read, SVG file |
| `POST /api/brand-kits` · `PUT /api/brand-kits/:id` · `DELETE /api/brand-kits/:id` | Save settings; the server draws the SVG itself |
| `GET /api/qr-codes?client=` · `POST /api/qr-codes` · `DELETE /api/qr-codes/:id` | Saved QR codes; the server rebuilds and checks the payload |
| `GET /api/templates` · `GET /api/templates/context?lead=` or `?client=` (`&quote=`, `&invoice=`) | Library; fill values and consent fields |
| `POST /api/templates` · `PUT /api/templates/:id` · `POST /api/templates/:id/duplicate` · `/archive` · `/reset` · `POST /api/templates/reset-defaults` | Editing |

Tables (migration `008_brand_qr_templates.sql`): `brand_kits`, `qr_codes`, `message_templates`. See section 3o of
`docs/DATA-MAP.md`.
