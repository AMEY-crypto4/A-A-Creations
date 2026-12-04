# Design direction: A&A Creations public site

Date: 2026-12-04. Applies to `apps/site`. Tokens live in one file: `apps/site/src/styles/tokens.css`.

## The idea

**"Upgrade."** The brand sells one thing: rebuilding the website a business has outgrown. The site
itself is the proof, so it must feel like a precise, finished product, not a template. The visual
language is a **workshop sheet**: warm paper, ink type, hairline rules like a blueprint, numbered mono
labels, and very large, confident headlines. The logo's two squares (amber + cobalt) and the up-right
arrow ("upgrade") are the only decoration we repeat.

What we avoid: stock photos, fake screenshots, gradients for their own sake, glassmorphism, emoji,
carousels, fake counters, logo walls, "trusted by". Every illustration is drawn in CSS/SVG and labelled.

## Palette (from the audit KEEP list)

| Token | Hex | Use |
|---|---|---|
| `--ink` | `#14161f` | Text on light, dark sections, footer |
| `--paper` | `#f5f6f3` | Page background |
| `--cobalt` | `#2f5fff` | Actions: primary buttons (white text, 5.0:1), links, focus rings on light (4.6:1 on paper) |
| `--amber` | `#ffb338` | Accent only: brand square, highlights and buttons **on dark backgrounds** (10:1 on ink). Never text on light, never a focus ring |
| `--slate` | `#5b616e` | Secondary text on light (5.7:1 on paper) |
| `--cobalt-soft` | `#9db4ff` | Links and focus rings on dark (8.9:1 on ink) |
| `--wa` | `#075e54` | WhatsApp button (white icon 7.7:1), with a white ring so it shows on dark sections |

Gradients: one restrained cobalt glow on dark sections (radial, low opacity). No gradient text.

## Type

- **Display:** Bricolage Grotesque Variable, 650–800 weight, tight tracking (-0.03em), line height ~1.
  Headlines are big: hero `clamp(2.6rem, 1.4rem + 5.6vw, 5.75rem)`.
- **Body:** Instrument Sans Variable, 17px base, line height 1.6, measure max ~66ch.
- **Labels:** JetBrains Mono Variable, uppercase, 0.75–0.8rem, letter-spacing 0.08em, for eyebrows
  ("01 — The signs"), prices' units, table headers and badges.
- All three are self-hosted from `@fontsource-variable/*` (no Google Fonts, no third-party requests).
  The latin `wght` files for Bricolage and Instrument Sans are preloaded.

## Grid and spacing

- Container 1200px max, gutters `clamp(16px, 4vw, 40px)`. 12-column grid from 1024px, single column on
  phones. Sections breathe: `clamp(64px, 10vw, 128px)` vertical padding.
- Hairline rules (`1px` ink at 12%) separate sections and list items, like a spec sheet.
- Mobile first. Checked at 360, 768 and 1280. No horizontal scroll anywhere; wide tables scroll inside
  their own labelled, focusable region with a sticky first column.

## Components

- **Buttons:** 48px tall, 2px radius-light corners (8px), cobalt primary, ink outline secondary, amber
  primary only on dark sections. Every tap target is at least 44 × 44px.
- **Price cards:** dark (ink) cards; the Recommended card is cobalt. Prices in Bricolage, units in mono.
- **Eyebrows:** mono label with a small amber/cobalt square pair.
- **Cards:** white on paper with a hairline border; hover lifts 4px with a soft shadow.
- **Before/after slider:** a labelled illustration of a fictional business ("Kesar Kitchen"); mock
  content is `aria-hidden`; the handle is a 44px `role="slider"` with keyboard, Pointer Events and
  `aria-valuetext`.
- **Forms:** shared styles in `apps/site/src/styles/forms.css` (enquiry, audit, data-rights and
  withdrawal forms). Paired email/phone fields sit in a dashed fieldset ("one is enough"); radio
  choices are full-width cards with the selected one in cobalt tint. The one-step withdrawal form has
  an amber top edge so it is easy to find.
- **Insights:** article column at reading width (`--measure`) with a sticky topic box on desktop; tag
  chips are 44px pills with `aria-current` on the active one; cards show date, reading time and tags.
- **Empty collections render nothing:** case studies and testimonials appear only once a real entry
  with recorded permission exists. No placeholder quotes or logos, ever.

## Motion (purposeful, optional)

- Hero entrance (CSS only), scroll reveal (IntersectionObserver, only for content below the fold at
  load), card hover lift, comparison bars that grow when they enter the view, and check marks that draw in.
- Everything sits behind `prefers-reduced-motion: no-preference`. With reduced motion nothing moves.
- **Content is never hidden without JavaScript.** Reveal classes are added by script, only to elements
  that are off-screen at that moment. `noscript.css` expands the mobile menu and hides JS-only widgets.

## Accessibility rules

WCAG 2.2 AA: contrast as in the palette table, visible 3px focus outlines (cobalt on light,
`--cobalt-soft` on dark), skip link, one `<main>`, labelled inputs, `aria-expanded` on the menu button,
native `<details>` for the FAQ, `aria-pressed` on the currency toggle, polite live region for the
estimator total. Axe runs on every page in the e2e suite.

## Voice

Plain Indian English (enquiry, optimise, colour), short sentences, no hype. Never promise rankings or AI
recommendations. Never invent clients, numbers or reviews. Prices and facts are rendered from
`content/*.json`; page copy lives in `apps/site/src/copy/en/` so Hindi and Marathi can be added as
`copy/hi/` and `copy/mr/` later (Astro i18n is already configured for `en`, `hi`, `mr` with English
unprefixed; no hreflang until a translation exists).

## Security constraints on design

Strict CSP: no inline scripts, no inline styles, no `style=` attributes. Dynamic sizes are SVG
attributes or set through the CSSOM from bundled scripts. `astro.config.mjs` sets
`build.inlineStylesheets: 'never'` and `vite.build.assetsInlineLimit: 0`.
