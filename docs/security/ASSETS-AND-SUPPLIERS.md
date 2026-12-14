# Assets and suppliers

Version 1.0, 2026-12-04. Update when anything is added or closed (ISO/IEC 27001 A.5.9, A.5.19–5.23).
Personal A&A accounts only: no employer accounts appear here.

## Information assets

| Asset | Class | Location | Owner | Backup |
|---|---|---|---|---|
| Public website source and content | Public | GitHub `AMEY-crypto4/A-A-Creations` | Amey | Git history |
| Pricing workbook (legacy xlsx), playbook (`private/`) | Internal | Laptop (repo, `private/` git-ignored) | Amey | Weekly off-site copy |
| Studio database (leads, clients, quotes, invoices, projects, consent records, audit log) | Confidential | Laptop `studio-data/studio.sqlite` (git-ignored) | Amey | Daily `studio-data/backups/`, weekly off-site |
| Enquiry submissions | Confidential | Netlify Forms (US) until exported to Studio, then deleted from Netlify | Amey | Studio |
| Client site source and catalogue CSVs | Confidential until published | Studio `studio-data/sites/`, client's own hosting | Client (A&A processes) | Client hosting + Studio backup |
| Business registration details (Udyam, GSTIN) | Public identifiers | `content/business.json` | Amey | Git |
| Bank and UPI details for invoices | Confidential | Studio database only | Amey | Studio backups |

## Devices

| Device | Protection | Notes |
|---|---|---|
| Windows laptop | BitLocker, Defender, auto-lock 5 min, automatic updates | Owner to confirm BitLocker status |
| Phone | Screen lock, encryption, authenticator app | Holds WhatsApp Business and authenticator codes |
| Backup drive | BitLocker To Go | Stored separately from the laptop |

## Suppliers

| Supplier | Purpose | Data shared | Region | Security | Exit plan |
|---|---|---|---|---|---|
| GitHub (personal `AMEY-crypto4`) | Code hosting | Source code (public repo), no client data | US | MFA, secret scanning, Dependabot | Clone anywhere |
| Netlify (free) | Public site hosting, enquiry function, Netlify Forms | Enquiry form fields | Functions/Forms in US | MFA, HTTPS, deploy history | Static site runs on any host; export Forms CSV |
| Google (A&A Gmail) | Email, form notifications, Search Console | Enquiry notification emails | Global | MFA | Export via Takeout |
| Tailscale (free Personal plan, A&A Gmail sign-in) | Private network so the owner's phone and computers can open Studio on the laptop (`apps/studio/docs/remote-access.md`) | Device names, Tailscale addresses, login email, connection metadata. Studio data travels end-to-end encrypted between the owner's devices and is not readable by Tailscale | US / Canada (coordination); relays worldwide carry only encrypted traffic | Studio still listens on 127.0.0.1; only allowed Tailscale logins get in; Funnel refused; Google account MFA | Turn off: remove the two `STUDIO_REMOTE_` settings and run `tailscale serve reset`; Studio keeps working on the laptop |
| WhatsApp Business | Client communication | Names, numbers, messages | Global | Two-step verification PIN | Export chats |
| Domain registrar (when bought) | Domain | Owner's contact details | Varies | MFA, registrar lock | Transfer out |
| Google Maps Platform (optional) | Lead finder (Places API) | Search terms only | Global | API key restricted to Places, server-side only | Turn off |
| OpenStreetMap Overpass API (optional, free) | Lead finder | Search area/category only | EU | Public data (ODbL); attribution required | Turn off |
| Cloudflare Turnstile (optional, off) | Spam protection | Visitor challenge signals | Global | Server-side verification | Turn off |
