# Design system: Midnight glass

Date: 2026-12-14. Applies to the public site (`apps/site`) and the owner dashboard (`apps/studio`).
Site tokens live in `apps/site/src/styles/tokens.css`; Studio tokens are at the top of
`apps/studio/src/styles/app.css`. Both use the same names and values listed here.

Chosen by the owner on 2026-12-14 from three directions (Live build, Liquid glass, Editorial bold) and
five Liquid glass palettes. The reference boards are in the "A&A Creations design directions" design
canvas. Generated client websites (`packages/sitegen`) keep their own themes and are not affected.

## The idea

**Websites that feel like an app.** Dark, calm surfaces with soft colour glowing behind frosted glass
panels. The site should feel like a modern app, because that is what we sell: fast, mobile-first sites
that feel finished. Decoration is limited to the glows, the glass and the logo's two squares (cobalt and
amber). Every illustration is drawn in CSS or SVG and labelled.

What we still avoid: stock photos, fake screenshots of real brands, gradient text, emoji, carousels, fake
counters, logo walls and "trusted by" claims.

## Palette

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0c1020` | Page background |
| `--surface-solid` | `#171c33` | Solid panels: fallback when blur is not available, dense tables, inputs on glass |
| `--glass` | `rgb(255 255 255 / 0.07)` | Glass panel fill |
| `--glass-strong` | `rgb(255 255 255 / 0.12)` | Hover and active glass, header after scrolling |
| `--glass-border` | `rgb(255 255 255 / 0.16)` | 1px border on glass panels |
| `--text` | `#eef0ff` | Body text and headings |
| `--text-muted` | `#b4bad3` | Secondary text |
| `--text-faint` | `#8c93ad` | Hints and placeholders only. Never on `--glass-strong` |
| `--link` / `--focus` | `#9db4ff` | Links, focus rings, tags (dark text `#0c1020` on a `#9db4ff` fill) |
| `--accent` | `#ffb338` | Primary buttons, badges, highlights. Text on it is `#14161f` |
| `--glow-1/2/3` | `#3b4bd6`, `#8b3fd1`, `#0e8fa8` | Background glows only, never text |
| `--feat` | `#eef0ff` | Inverted "featured" card (the Recommended price). Text `#14161f`, muted `#3f4656`, button `#14161f` with white text |
| `--line` | `rgb(255 255 255 / 0.14)` | Hairlines and dividers |
| `--input-border` | `rgb(255 255 255 / 0.40)` | Form field borders (3.8:1, meets the 3:1 rule) |
| `--ok` | `#6ee7b7` | Success text; on a 12% fill of itself |
| `--danger` | `#ffb4ab` | Errors; on a 12% fill of itself |
| `--warn` | `#ffcf7a` | Warnings |
| `--wa` | `#075e54` | WhatsApp button with white text (7.7:1) and a 2px white ring so it shows on dark |
| Brand squares | `#2f5fff`, `#ffb338` | The logo only |

Measured contrast (WCAG 2.2 AA needs 4.5:1 for text):

| Text | on `--bg` | on `--glass` | on `--surface-solid` |
|---|---|---|---|
| `--text` | 16.7 | 14.1 | 14.8 |
| `--text-muted` | 9.8 | 8.3 | 8.7 |
| `--text-faint` | 6.2 | 5.3 | 5.5 |
| `--link` | 9.4 | 7.9 | 8.3 |
| `--ok` / `--danger` / `--warn` | 12.4 / 11.1 / 13.0 | 10.5 / 9.4 / 11.0 | 11.0 / 9.9 / 11.6 |

Button text: `#14161f` on amber 10.1, white on WhatsApp green 7.7, `#14161f` on `--feat` 15.9.

## Glass, and how it stays fast

```css
.glass {
  background: var(--glass);
  border: 1px solid var(--glass-border);
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.12);
}
.glass--blur { -webkit-backdrop-filter: blur(18px) saturate(1.5); backdrop-filter: blur(18px) saturate(1.5); }
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass--blur { background: var(--surface-solid); }
}
@media (prefers-reduced-transparency: reduce) {
  .glass, .glass--blur { background: var(--surface-solid); backdrop-filter: none; }
}
```

- **Blur only where it shows.** Backdrop blur is costly on low-end Android phones, so only the header,
  the hero panel, the floating hero cards, the final call-to-action panel and dialogs (the Studio
  command palette and modals) use `.glass--blur`. Every other card uses the plain `.glass` fill, which
  looks almost the same over the dark background.
- **Glows are gradients, not blurred shapes.** The background glow is one fixed layer of three
  `radial-gradient`s (no `filter: blur`). It drifts slowly by animating `transform` only, on a 24 s or
  longer cycle, and only on screens 768px and wider with `prefers-reduced-motion: no-preference`.
  Phones get the same glows, standing still.
- The glow layer is `position: fixed`, `z-index: -1`, `pointer-events: none` and `aria-hidden`.

## Type

- **Plus Jakarta Sans Variable** for headings and body on the site, and for Studio headings, page titles
  and big numbers. Headings 750–800 weight, letter-spacing -0.035em, line height about 1.05. Hero
  `clamp(2.6rem, 1.4rem + 5.6vw, 5.5rem)`. Body 17px, line height 1.6, measure about 66ch.
- **Inter Variable** stays as Studio's body and table font (dense data, tabular numbers).
- **JetBrains Mono Variable** for item codes, invoice numbers, prices' units and small labels only.
- All self-hosted from `@fontsource-variable/*`. No Google Fonts, no third-party requests. The latin
  `wght` file of Plus Jakarta Sans is preloaded on the site.
- Bricolage Grotesque and Instrument Sans stay installed: the client-site generator, the logo builder
  and the social preview images use them.

## Shape and space

- Radius: buttons and chips are pills (999px); cards 24px; large panels 32px; inputs 14px; small
  items 10px.
- Container 1200px, gutters `clamp(16px, 4vw, 40px)`, sections `clamp(64px, 10vw, 128px)` apart.
  Mobile first; checked at 360, 768 and 1280; no horizontal scroll anywhere.
- Tap targets are at least 44 × 44px. Buttons are 48px tall on the site, 40px in Studio.

## Components (site)

- **Header:** a floating glass pill (blurred), sticky, with the logo, links and an amber "Free audit"
  button. The mobile menu is a glass sheet; `aria-expanded` on its button.
- **Hero:** centred headline, two buttons (amber primary, glass secondary), then a labelled
  illustration of a fictional business site in a glass browser frame, with floating glass cards
  (WhatsApp enquiry, Google Maps, mobile-first) that bob gently.
- **Cards and bento:** glass cards, 24px radius; on hover (fine pointers only) they lift 6px with a
  slight 3D tilt.
- **Price cards:** glass; the Recommended card is the inverted `--feat` card with an amber badge.
- **Forms:** inputs on `--surface-solid` with `--input-border`, 14px radius, `--focus` ring. Radio
  choices are glass cards; the selected one gets a `--link` border and a 12% fill. Shared styles stay in
  `apps/site/src/styles/forms.css`.
- **Tables:** on `--surface-solid`, hairline rows, sticky first column inside a labelled, focusable
  scroll region.
- **Empty collections render nothing:** case studies and testimonials appear only once a real entry
  with recorded permission exists.

## Components (Studio)

- **Shell:** glass sidebar and title bar over the same glow background; content panels are `.glass`
  cards; tables and long forms sit on `--surface-solid` for reading comfort.
- **Documents stay on paper.** Quotes, invoices, proposals, agreements, template previews, the logo
  canvas and QR previews render on a white sheet (`#ffffff`, ink text) inside the dark UI, because that
  is what gets printed or sent. `print.css` always prints light.
- **Command palette (Ctrl K / Cmd K):** a blurred glass dialog to jump to any section or start a common
  action (new lead, new quote, new invoice, find leads, new website), and to find leads and clients by
  name. Accessible combobox: arrow keys, Enter, Esc, focus returns to where it was.
- **Status pills:** text in `--ok`, `--danger`, `--warn` or `--link` on a 12% fill of the same colour.

## Motion (purposeful, optional)

- Site: hero entrance, floating cards, WhatsApp bubbles that appear in turn, scroll reveal for content
  below the fold, card lift on hover, a dot that travels along the process line, buttons that spring
  slightly on hover.
- Studio: panels fade up once on load; hover states; the command palette scales in. Nothing loops in
  Studio.
- Everything sits behind `prefers-reduced-motion: no-preference`. With reduced motion nothing moves.
- **Content is never hidden without JavaScript.** Reveal classes are added by script, only to elements
  that are off-screen at that moment. `noscript.css` expands the mobile menu and hides JS-only widgets.

## Accessibility rules

WCAG 2.2 AA: contrast as measured above; visible 3px `--focus` outlines on the site, 2px in Studio;
skip link; one `<main>`; labelled inputs; `aria-expanded` on the menu button; native `<details>` for
the FAQ; `aria-pressed` on the currency toggle; a polite live region for the estimator total. Glass is
never the only thing separating text from the background: every glass panel has a border. Axe runs on
every site page and on Studio screens in the e2e suites. `color-scheme: dark` is set so form controls
and scrollbars match.

## Voice

Plain Indian English (enquiry, optimise, colour), short sentences, no hype. Never promise rankings or AI
recommendations. Never invent clients, numbers or reviews. Prices and facts are rendered from
`content/*.json`; page copy lives in `apps/site/src/copy/en/` so Hindi and Marathi can be added as
`copy/hi/` and `copy/mr/` later (Astro i18n is configured for `en`, `hi`, `mr` with English
unprefixed; no hreflang until a translation exists).

## Security constraints on design

Strict CSP on the site: no inline scripts, no inline styles, no `style=` attributes. Dynamic sizes are
SVG attributes or set through the CSSOM from bundled scripts. `astro.config.mjs` sets
`build.inlineStylesheets: 'never'` and `vite.build.assetsInlineLimit: 0`. Studio keeps its own CSP and
listens on 127.0.0.1 only.
