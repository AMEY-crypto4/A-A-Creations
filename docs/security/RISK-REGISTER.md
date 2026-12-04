# Risk register

Version 1.0, 2026-12-04. Method: likelihood (L) 1–3 × impact (I) 1–3 (`docs/security/ISMS.md` §5).

| # | Risk | L | I | Score | Treatment | Status / due |
|---|---|---|---|---|---|---|
| R1 | Legacy internal tools and open Netlify Functions still live on aacreations.netlify.app (no auth; old shared passcode public in the GitHub repo) | 3 | 3 | 9 | Deploy the rebuilt site (removes them and returns 404 for old tool URLs); never reuse the passcode; check Netlify Blobs/Forms for stored data and delete it | **Open: urgent** |
| R2 | Gmail or GitHub account takeover (phishing) | 2 | 3 | 6 | MFA with authenticator app, recovery codes offline, password manager, review sessions quarterly | Owner to confirm MFA on all accounts |
| R3 | Laptop lost or stolen with Studio data | 2 | 3 | 6 | BitLocker, auto-lock, off-site encrypted backups, Studio TOTP | Owner to confirm BitLocker is on |
| R4 | Secret committed to the public repo | 2 | 3 | 6 | `.env` git-ignored, `.env.example` only, GitHub secret scanning, review diffs before push; consider making the repo private | Controls in place |
| R5 | Studio data loss (disk failure, bad update) | 2 | 3 | 6 | Daily automatic backups (30 kept), weekly off-site copy, quarterly restore test | Controls in place; off-site copy is the owner's routine |
| R6 | WhatsApp number banned for unsolicited bulk messages | 2 | 3 | 6 | Opt-in only, log `whatsapp_opt_in_at`, no blasts (playbook rules) | Controls in place |
| R7 | Client site compromised via a vulnerable dependency | 1 | 3 | 3 | Static sites with no server code, strict CSP, Dependabot | Controls in place |
| R8 | Collecting ID documents (Aadhaar, PAN, bank) for platform onboarding | 1 | 3 | 3 | Policy: client uploads directly to platforms; checklists reworded (DECISIONS P-31) | Closed |
| R9 | Health data received from clinic sites | 2 | 2 | 4 | Clinic sites never collect medical details; WhatsApp notice; clinic privacy notice | Controls in place |
| R10 | Free-tier pause or credit exhaustion takes the site down | 2 | 2 | 4 | Client sites on clients' own accounts; upgrade triggers documented | Monitor monthly |
| R11 | Google Places data stored against its terms | 2 | 1 | 2 | Store place_id + own notes; refresh other fields; prefer OpenStreetMap (ODbL, attribution) | Accept and monitor |
| R12 | Using employer code, data or contacts in A&A work | 1 | 3 | 3 | Strict separation (DECISIONS S-3, playbook "keep it clean"); personal accounts only | Controls in place |
| R13 | Wrong invoice/GST treatment | 2 | 2 | 4 | `gstRegistered` flag drives tax mode; CA to confirm SAC and GST threshold | Owner to confirm with CA |
| R14 | Misleading marketing claims (stats, "ISO certified", fake reviews) | 1 | 2 | 2 | Content rules in `docs/BRIEF.md` §0, tests scan for banned phrases | Controls in place |
