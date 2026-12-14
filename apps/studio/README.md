# A&A Studio

The private back office for A&A Creations. It runs only on this PC (127.0.0.1) and covers leads and
outreach, clients and the pipeline, quotes and invoices (GST-ready numbering, amount in words, A4 print),
projects with checklists, the business profile (writes `content/business.json`), the price list with
margins, and settings (security, sessions, backups, audit log, data export).

- Server: Node 24 running TypeScript directly (`node server/main.ts`), `node:http`, `node:sqlite`.
- UI: React 19 + Vite, served by the same server from `dist/` after a build.
- Data: `studio-data/studio.sqlite` (gitignored) plus `studio-data/backups/`.

## Run it

From the repo root:

```bash
npm run studio          # build the UI, then start Studio on http://127.0.0.1:4310
```

On Windows, to keep it running in the background (and use it from your phone and other computers, see
[docs/remote-access.md](docs/remote-access.md)):

```bash
npm run studio:start    # start in the background if not running, then open it
npm run studio:stop     # stop it (for example before restoring a backup)
npm run studio:update   # after git pull: stop, rebuild the UI, start again
```

`apps/studio/scripts/windows/install-startup.ps1` starts Studio whenever you sign in to Windows.

The first visit shows setup: a password (12+ characters), the authenticator app (TOTP, mandatory) and
10 recovery codes. Save the codes offline.

For development, two terminals:

```bash
npm run dev -w @aa/studio   # API server on 4310, restarts on server changes (--dev allows the Vite origin)
npm run ui -w @aa/studio    # Vite on http://127.0.0.1:5173, proxies /api to 4310
```

Other scripts (`-w @aa/studio`): `build` (UI only), `serve` (start without building), `reset-auth`.

### Settings (`apps/studio/.env`)

Copy `.env.example` to `.env`. Every value is optional and real environment variables win.

| Variable | Default | What it does |
| --- | --- | --- |
| `STUDIO_DATA_DIR` | `<repo>/studio-data` | Database and backups folder |
| `STUDIO_PORT` | `4310` | Port on 127.0.0.1 (Studio never binds to the network) |
| `STUDIO_BUSINESS_JSON` | `<repo>/content/business.json` | Business profile file Studio edits (tests use a copy) |
| `STUDIO_REMOTE_ORIGIN` | empty (off) | Your private Tailscale address, `https://<device>.<tailnet>.ts.net`, for remote access through Tailscale Serve. See `docs/remote-access.md` |
| `STUDIO_REMOTE_LOGINS` | empty | Tailscale logins allowed in (comma-separated). Required when `STUDIO_REMOTE_ORIGIN` is set |
| `STUDIO_DIST_DIR` | `apps/studio/dist` | Built UI folder to serve (parallel test runs use their own) |
| `GOOGLE_PLACES_API_KEY` | empty | Optional second source for Find leads (Google Places API (New)); kept server-side. See `docs/lead-finder-and-audit.md` |
| `STUDIO_NOMINATIM_URL`, `STUDIO_OVERPASS_URL`, `STUDIO_PLACES_URL` | public endpoints | **Tests only:** point Find leads at local stub servers |
| `STUDIO_AUDIT_TEST_ALLOW` | empty | **Tests only:** exact `127.0.0.1:<port>` or `[::1]:<port>` addresses the website audit may reach (comma-separated). Never set it on the real Studio; nothing else can switch the audit's address guard off |

### Tests

```bash
npx vitest run apps/studio                          # unit and API tests (temporary databases)
npx tsc -p apps/studio/tsconfig.json --noEmit       # type check
npm run e2e:studio   # every Studio spec, each on a fresh Studio in Chrome on 127.0.0.1:4311
npx playwright test -c tests/e2e/studio.config.ts studio-palette   # one spec only
# One tool's spec on its own port and build folder (lets several runs go at once):
# STUDIO_E2E_PORT=4312 STUDIO_E2E_DIST=test-results/dist-4312 npx playwright test -c tests/e2e/studio.config.ts studio-qr
```

The e2e run builds Studio and starts it with a throwaway data folder and a copy of `business.json` under
`test-results/studio-e2e-data/`. Screenshots go to `test-results/studio/`.

## Security model

Studio holds client personal data and bank details, so it is locked down even though it is local.

- **Network:** listens on 127.0.0.1 only (`STUDIO_HOST` other than that is refused). Requests with any
  other `Host` header are rejected, which blocks DNS rebinding.
- **Remote access (optional, off by default):** your own phone and computers reach Studio through
  Tailscale Serve on this computer. A request that came through a proxy is let in only when remote access
  is on, it names the Tailscale address (or loopback) and Tailscale's `Tailscale-User-Login` header is in
  `STUDIO_REMOTE_LOGINS`. Public Funnel links carry no identity and are refused. Sign-ins record
  `via: tailscale` or `via: this_computer` in the audit log. See `docs/remote-access.md`.
- **Sign-in:** scrypt password hash (N=2^15), mandatory TOTP with replay protection, 10 single-use
  recovery codes (hashed). Five failed attempts lock sign-in for 15 minutes. Every attempt is audited.
- **Sessions:** random token in an `HttpOnly; SameSite=Strict; Path=/` cookie (`Secure` on the https
  Tailscale address; left off on this computer, which is plain http on localhost), stored hashed, 30-minute idle and 12-hour absolute lifetime,
  revocable in Settings > Sessions. Changing the password ends other sessions.
- **CSRF:** every non-GET request needs the `X-Studio: 1` header and a matching `Origin`.
- **Access:** every `/api` route needs a session unless it is in `PUBLIC_ROUTES` (status, setup, login).
  A test fails if a new route is public by accident.
- **Input:** each route validates its body against an explicit field list (`server/validate.ts`), so
  unknown fields are dropped (no mass assignment). SQL uses bound parameters only.
- **Output:** React text rendering only; no `dangerouslySetInnerHTML` or `innerHTML`. CSP has no
  `unsafe-inline` (`script-src 'self'; style-src 'self'`, `frame-ancestors 'none'`, and so on).
- **CSV:** exports prefix cells that start with `= + - @` (and tab or CR) so spreadsheets do not run them.
- **Numbering:** quote and invoice numbers come from a counter row updated inside `BEGIN IMMEDIATE`
  transactions, so two tabs can never get the same number. Issued invoices cannot be edited, only voided.
- **Audit log:** append-only (SQLite triggers refuse UPDATE and DELETE). Details never hold names,
  phone numbers, emails or notes.
- **Stored in plain form, by design:** the TOTP secret (it has to be readable to check codes) and the
  bank details on the Business profile private tab. Both live only in the local database, never in
  `business.json` or the website. Protect the Windows account and the disk (BitLocker).

Lost the phone and the recovery codes? Stop Studio and run `node apps/studio/server/reset-auth.ts --yes`.
It wipes only the password, TOTP secret, codes and sessions (and logs that it did); setup then runs again.

## Backups and restore

- Studio takes a backup at start-up when the newest one is older than 24 hours. **Settings > Backups >
  Back up now** takes one on demand. Backups are `VACUUM INTO` copies named
  `studio-YYYYMMDD-HHMMSS.sqlite` in `<data>/backups`; the newest 30 are kept.
- Keep an encrypted copy off the laptop, for example on a pendrive: see [docs/backups.md](docs/backups.md).
- **Restore:** stop Studio; copy the chosen backup over `<data>/studio.sqlite`; delete
  `studio.sqlite-wal` and `studio.sqlite-shm` if present; start Studio. Sign in with the password and
  authenticator that were current when the backup was taken.
- **Settings > Data export** downloads every table as JSON (without password hashes, TOTP secrets,
  recovery codes or session tokens).

## Add a module (wave 2)

A module is one server route file, optional migrations, and one registry entry in the UI.

1. **Database (if needed):** add `server/migrations/NNN_name.sql` with the next number (current last:
   `010_compliance_proposals.sql`). Migrations run in order at start-up, each in a transaction. Never edit an
   applied one.
2. **API:** create `server/routes/<name>.ts` exporting `default function (r: Router)` and add it to
   `routeModules` in `server/routes/index.ts`. Routes need a session by default. Validate bodies with
   `parse()` from `server/validate.ts`, write with `tx()` for anything multi-step, and call `audit()` for
   every change (no personal data in details). Use `logActivity()` to add a line to a lead or client
   timeline.
3. **UI:** add `src/modules/<id>/<Page>.tsx` (props: `PageProps`) and replace the matching `comingNext(...)`
   placeholder in `src/modules/registry.ts` with a full entry (`id`, `title`, `icon`, `group: 'Tools'`,
   `route`, `component`, optional `routes`). The sidebar, tabs and `data-testid="nav-<id>"` follow.
   Fetch with `useApi()` from `src/hooks.ts`; mutate with `post`/`put`/`del` from `src/api.ts`
   (they send the CSRF header and refresh open pages). Use the shared components in
   `src/components/ui.tsx` (fields, `Dialog`, `Notice`, `Badge`, `TableWrap`, `WhatsAppButton`).
4. **Tests:** add `test/<name>.test.ts` using the helpers in `test/helpers.ts` (temporary database and a
   signed-in agent).

Hooks already in place for the planned tools:

| Tool | Ready for it |
| --- | --- |
| Lead finder (OpenStreetMap / Google Places) | `leads.source_ref` (place id, unique per source) and `leads.website_score` |
| Website audit | `leads.website_score` (0-100), lead status `audit_sent`, pipeline stage `audit_sent` |
| Compliance centre | `dsr_requests` table (website data requests, imported from the Netlify export), `consent_records` (insert-only evidence), `marketing_withdrawn_at` on leads and clients, the audit log |
| Message templates | `src/messages.ts` (WhatsApp texts), `GET /api/profile` for business fields |
| Proposals & agreements | accepted quotes (`GET /api/quotes/:id`) and the print layout in `src/modules/print/` |
| QR codes | `server/qr.ts` (the `qrcode` package) and `img-src data: blob:` in the CSP |
| Site generator | `@aa/sitegen` is already a dependency; `frame-src 'self'` is allowed for previews |
