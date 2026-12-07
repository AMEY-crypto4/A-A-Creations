# A&A Creations

Websites with WhatsApp catalogues for local businesses (jewellers, clinics, shops), and the tools
to run that business as one person. Owner: Amey Parab. Personal business: no employer code, data or
accounts are used anywhere in this repository (`docs/DECISIONS.md` S-3).

**This repository is public.** Never commit `studio-data/`, `clients/`, `private/`, `.env` or any
client file. `.gitignore` already blocks them; check `git status` before every commit anyway.

## What is in here

| Folder | What it is | Guide |
|---|---|---|
| `apps/site` | The public website (Astro, static, one Netlify Function for the forms) | `apps/site/README.md` |
| `apps/studio` | **Studio**, your private dashboard: leads, clients, quotes, invoices, projects and every tool. Runs only on your laptop at `http://127.0.0.1:4310` | `apps/studio/README.md` |
| `packages/sitegen` | The client-site generator (used by Studio's Site generator and the demos) | `packages/sitegen/README.md` |
| `packages/core` | Shared business data, money (paise, INR words, GST), WhatsApp links, escaping | code comments |
| `content/*.json` | One source of truth: business details, prices, industries | edit via Studio where possible |
| `demos/` | Three demo client sites (jeweller, clinic, shop) published under `/demos/` | `packages/sitegen/README.md` |
| `docs/` | Decisions, architecture, data map, DPDP/ISO documents, incident plan | `docs/` |
| `legacy/site-v1` | The old site, kept for reference only. Never deploy it again | none |
| `private/` | Your sales playbook (git-ignored, only on this laptop) | `private/playbook/` |

## First time on a laptop

1. Install Node.js 24.11 or newer (`node -v`).
2. In this folder: `npm ci`
3. Start Studio: `npm run studio`, then open `http://127.0.0.1:4310`.
4. First run: choose a long password, scan the QR code with an authenticator app (Google Authenticator,
   Microsoft Authenticator or similar), enter the code, and **write the recovery codes on paper**.
5. Studio → Business profile: fill in the items marked "needed" (registered name, Udyam number, city).

Lost the authenticator and the recovery codes? `npm run reset-auth -w @aa/studio` (local only; your
data stays).

## A normal working day in Studio

1. **Home → Today**: follow-ups due, hot leads not contacted, unpaid invoices.
2. **Find leads**: search a category and area (OpenStreetMap, free; Google Places if you add a key),
   keep the ones without a website or with a weak one, **Add as leads**.
3. **Website audit**: audit their site (or bulk-audit many), send the 3-problem WhatsApp summary or
   the printable report. Message only people who agreed to hear from you; never bulk-blast.
4. **Leads**: log every contact (WhatsApp, call, visit) so the next follow-up date is set for you.
   Export the follow-ups calendar (.ics) to your phone.
5. **Quotes → Proposal → Agreement → Deposit invoice → Payment**: all from one client page.
6. **Projects**: the checklist for each build; **Site generator** builds the site, previews it, and
   gives you the zip to deploy on the client's own Netlify account.
7. **Logo & brand kit, QR codes, Message templates**: ready-made assets for each client.
8. **Compliance**: rights requests (30 days), consent records, retention clean-up, breach log.

Backups: Studio copies its database to `studio-data/backups/` every day. Once a week copy the newest
backup to an encrypted USB drive or your personal encrypted cloud storage.

## Change the public website

Prices: `content/pricing.json`. Business details: Studio → Business profile. Words: `apps/site/src/copy/en/`.
Blog posts and case studies: `apps/site/README.md`. Then:

```bash
npm run check          # type check + unit tests
npm run build:site     # builds demos + site into apps/site/dist
npm run e2e            # browser tests (site, demos, Studio) in Chrome
```

## Deploy the public website (you do this; nothing deploys automatically from here)

Follow `apps/site/README.md` → "Deploy (Netlify)". **Do this soon**: the old site at
aacreations.netlify.app still serves the old internal tools and open functions (risk R1 in
`docs/security/RISK-REGISTER.md`). Deploying the new site removes them. Never reuse the old shared
passcode anywhere.

## Your open items

Business facts (`docs/DECISIONS.md` → "Owner items still open"): registered name and Udyam number,
base city, GST status, domain, whether your name may appear as Grievance Officer, real work samples.

Security (`docs/security/ISMS.md`):
- [ ] Deploy the new site (removes the legacy tools); then check Netlify Forms and Blobs for old
      stored data and delete it.
- [ ] MFA with an authenticator app on the A&A Gmail, GitHub (`AMEY-crypto4`), Netlify and the
      domain registrar; recovery codes stored offline.
- [ ] Disk encryption on this laptop. It runs Windows 11 Home, so this is "Device encryption"
      (Settings → Privacy & security → Device encryption) rather than full BitLocker; turn it on and
      keep the recovery key in your Microsoft account or on paper.
- [ ] Consider making the GitHub repository private (the code is safe to show, but private is calmer).
- [ ] Ask a CA to confirm the SAC code (998314) and when GST registration becomes necessary.
- [ ] Have a lawyer review the agreement, DPA and privacy templates before relying on them.
- [ ] Google Places key (optional): only if the free OpenStreetMap results are not enough; restrict
      the key to the Places API and keep it in `apps/studio/.env`.

## Documents

`docs/DECISIONS.md` (why things are the way they are), `docs/ARCHITECTURE.md`, `docs/DATA-MAP.md`
(personal data, purposes, retention), `docs/COMPLIANCE.md` (site controls, DPDP mapping),
`docs/INCIDENT-RESPONSE.md`, `docs/security/` (ISMS, Statement of Applicability, risks, assets and
suppliers), `SECURITY.md` (how others report a vulnerability).

The security practices follow ISO/IEC 27001 controls; the business is **not** certified. Never write
"ISO certified", "ISO compliant" or "DPDP compliant" anywhere public.
