# Statement of Applicability (ISO/IEC 27001:2022 Annex A)

Version 1.0, 2026-12-04. Alignment record for a one-person business, not a certification.
"Yes" = applicable and implemented; "Partly" = applicable, gaps listed; "N/A" = not applicable with a
reason. Paths are in this repo. Review with `docs/security/ISMS.md` §8 every quarter.

## 5. Organisational controls (37)

| ID | Control | Applies | How / where |
|---|---|---|---|
| 5.1 | Policies for information security | Yes | `docs/security/ISMS.md` §2, §6 |
| 5.2 | Information security roles and responsibilities | Yes | ISMS §4 (owner holds all roles) |
| 5.3 | Segregation of duties | Partly | One person; compensating controls in ISMS §4 |
| 5.4 | Management responsibilities | Yes | Owner signs off reviews (ISMS §8) |
| 5.5 | Contact with authorities | Yes | CERT-In, Data Protection Board contacts in `docs/INCIDENT-RESPONSE.md` §2 |
| 5.6 | Contact with special interest groups | Partly | Follow CERT-In advisories and npm/GitHub security advisories |
| 5.7 | Threat intelligence | Partly | Dependabot alerts, CERT-In advisories; no paid feed |
| 5.8 | Information security in project management | Yes | Studio project checklists include security and DPDP pre-launch items |
| 5.9 | Inventory of information and other associated assets | Yes | `docs/security/ASSETS-AND-SUPPLIERS.md`, `docs/DATA-MAP.md` |
| 5.10 | Acceptable use of information and assets | Yes | ISMS §6.2–6.3 |
| 5.11 | Return of assets | Yes | Client handover checklist: access removed, accounts in client's name |
| 5.12 | Classification of information | Yes | ISMS §6.3 (Public / Internal / Confidential) |
| 5.13 | Labelling of information | Partly | Repo: `private/`, `studio-data/` git-ignored; printed documents marked Confidential where needed |
| 5.14 | Information transfer | Yes | No client data over unencrypted channels; site files via Netlify/zip; credentials via client invites |
| 5.15 | Access control | Yes | Studio owner-only, server-side checks on every route; clients own their accounts |
| 5.16 | Identity management | Yes | One owner identity per system; personal A&A accounts only |
| 5.17 | Authentication information | Yes | Password manager, scrypt hashes in Studio, recovery codes offline |
| 5.18 | Access rights | Yes | Quarterly review of connected apps and client account access (ISMS §8) |
| 5.19 | Information security in supplier relationships | Yes | Supplier register with data/region/exit plan |
| 5.20 | Addressing security within supplier agreements | Partly | Rely on providers' standard terms (Netlify, GitHub, Google); A&A's own DPA for clients (Studio: Compliance, Documents; template awaiting lawyer review) |
| 5.21 | Managing security in the ICT supply chain | Yes | Pinned npm versions, lockfile, Dependabot, no CDNs |
| 5.22 | Monitoring and change management of supplier services | Partly | Re-check free-tier limits each phase (`docs/research/FREE-TIER-AND-STACK.md`) |
| 5.23 | Information security for use of cloud services | Yes | MFA, least privilege, region recorded, exit plan per supplier |
| 5.24 | Incident management planning and preparation | Yes | `docs/INCIDENT-RESPONSE.md`; Studio breach log (Compliance, Breach log) |
| 5.25 | Assessment and decision on security events | Yes | Incident plan step 3 |
| 5.26 | Response to information security incidents | Yes | Incident plan steps 2–5 and templates; Studio breach log with live notice clocks (CERT-In 6 h, client 24 h, Board from 13 May 2027) and templates filled from the record |
| 5.27 | Learning from incidents | Yes | Incident plan step 6; risk register update; Studio will not close an incident without lessons |
| 5.28 | Collection of evidence | Yes | Incident plan step 7 (180 days minimum) |
| 5.29 | Information security during disruption | Yes | ISMS §6.9 |
| 5.30 | ICT readiness for business continuity | Partly | Backups + GitHub + Netlify history; restore tested quarterly (record dates) |
| 5.31 | Legal, statutory, regulatory and contractual requirements | Yes | `docs/research/DPDP-RULES.md`, `docs/COMPLIANCE.md`, Terms |
| 5.32 | Intellectual property rights | Yes | Self-hosted OFL fonts, own illustrations, no copied employer code; licences in client handover README |
| 5.33 | Protection of records | Yes | Invoices kept per tax rules; Studio audit log append-only; backups |
| 5.34 | Privacy and protection of PII | Yes | DATA-MAP, consent records, rights-request flow, retention purge (Studio Compliance centre, `apps/studio/docs/compliance-and-proposals.md`) |
| 5.35 | Independent review of information security | Partly | Optional yearly external review (ISMS §9) |
| 5.36 | Compliance with policies, rules and standards | Yes | Quarterly checklist (ISMS §8), recorded with last-done dates in Studio (Compliance, Overview) |
| 5.37 | Documented operating procedures | Yes | READMEs for site, Studio, sitegen; backup/restore and deploy steps |

## 6. People controls (8)

| ID | Control | Applies | How / where |
|---|---|---|---|
| 6.1 | Screening | N/A | No employees. If a freelancer is engaged: references + NDA first |
| 6.2 | Terms and conditions of employment | N/A | No employees; freelancer contract template to include security terms when needed |
| 6.3 | Awareness, education and training | Yes | Owner reviews CERT-In advisories and this ISMS quarterly |
| 6.4 | Disciplinary process | N/A | No employees |
| 6.5 | Responsibilities after termination or change | Partly | Freelancer offboarding: revoke all access same day (checklist) |
| 6.6 | Confidentiality or non-disclosure agreements | Yes | Confidentiality clause in client Terms/agreement; NDA for any freelancer |
| 6.7 | Remote working | Yes | ISMS §6.2: encrypted laptop, screen lock, no public PCs |
| 6.8 | Information security event reporting | Yes | `SECURITY.md`, `/.well-known/security.txt`, `/security/` page |

## 7. Physical controls (14)

| ID | Control | Applies | How / where |
|---|---|---|---|
| 7.1 | Physical security perimeters | Partly | Home office; laptop never left unattended in public |
| 7.2 | Physical entry | N/A | No office premises |
| 7.3 | Securing offices, rooms and facilities | N/A | No office premises |
| 7.4 | Physical security monitoring | N/A | No office premises |
| 7.5 | Protecting against physical and environmental threats | Partly | Off-site backups protect against loss/damage |
| 7.6 | Working in secure areas | N/A | No secure areas |
| 7.7 | Clear desk and clear screen | Yes | Auto-lock 5 minutes; no printed client data left out |
| 7.8 | Equipment siting and protection | Partly | Surge protection recommended; laptop kept at home office |
| 7.9 | Security of assets off-premises | Yes | BitLocker, phone encryption, screen locks |
| 7.10 | Storage media | Yes | Backup drive encrypted (BitLocker To Go); wiped before reuse |
| 7.11 | Supporting utilities | Partly | Laptop battery covers short outages; cloud hosting unaffected |
| 7.12 | Cabling security | N/A | Home network only |
| 7.13 | Equipment maintenance | Yes | OS and firmware updates (ISMS objectives) |
| 7.14 | Secure disposal or re-use of equipment | Yes | Reset with drive wipe; remove from Google/Apple accounts before disposal |

## 8. Technological controls (34)

| ID | Control | Applies | How / where |
|---|---|---|---|
| 8.1 | User end point devices | Yes | ISMS §6.2 |
| 8.2 | Privileged access rights | Yes | Studio role column with `requireRole`; provider admin accounts MFA-protected |
| 8.3 | Information access restriction | Yes | Studio on 127.0.0.1 only; optional remote access from the owner's own devices through Tailscale Serve, limited to listed Tailscale logins; auth on every API route |
| 8.4 | Access to source code | Yes | GitHub account with MFA; secrets never in code; consider making the repo private |
| 8.5 | Secure authentication | Yes | Studio: scrypt + mandatory TOTP + lockout; providers: MFA |
| 8.6 | Capacity management | Yes | Free-tier limits and upgrade triggers in `docs/ARCHITECTURE.md` |
| 8.7 | Protection against malware | Yes | Microsoft Defender; no downloads from untrusted sources; image type/size checks in sitegen |
| 8.8 | Management of technical vulnerabilities | Yes | Dependabot (`.github/dependabot.yml`), `npm audit`, update cadence |
| 8.9 | Configuration management | Yes | All config in git (`netlify.toml`, headers, pinned versions) |
| 8.10 | Information deletion | Yes | Studio retention purge and erasure workflow: dry run or preview first, then a short-lived confirm token; audit-logged with counts and ids only |
| 8.11 | Data masking | Partly | Consent records store hashed identifiers; logs avoid plain personal data |
| 8.12 | Data leakage prevention | Partly | `.gitignore` for `studio-data/`, `private/`, `.env`; CSV formula neutralising; no analytics/trackers |
| 8.13 | Information backup | Yes | Daily Studio backups, 30 kept, off-site weekly copy |
| 8.14 | Redundancy of information processing facilities | Partly | Netlify CDN for the site; Studio single-machine (accepted risk, backups) |
| 8.15 | Logging | Yes | Studio append-only audit log |
| 8.16 | Monitoring activities | Partly | Studio sign-in log; Netlify deploy notifications; uptime check via Care Plan routine |
| 8.17 | Clock synchronisation | Yes | Windows automatic time; servers use provider NTP |
| 8.18 | Use of privileged utility programs | Yes | `reset-auth.ts` only runs locally and is logged |
| 8.19 | Installation of software on operational systems | Yes | Pinned dependencies via lockfile; no ad-hoc installs on hosting |
| 8.20 | Networks security | Yes | HTTPS/HSTS on the site; Studio not exposed to the network |
| 8.21 | Security of network services | Yes | Provider TLS; strict security headers |
| 8.22 | Segregation of networks | Partly | Studio loopback-only, reachable remotely only over the owner's private Tailscale network (public Funnel refused); client sites on clients' own accounts |
| 8.23 | Web filtering | Partly | Website audit tool blocks private/loopback addresses (SSRF guard) |
| 8.24 | Use of cryptography | Yes | TLS, scrypt, SHA-256 hashing for consent ids, BitLocker |
| 8.25 | Secure development life cycle | Yes | ISMS §6.6 |
| 8.26 | Application security requirements | Yes | `docs/BRIEF.md` §3 requirements implemented and tested |
| 8.27 | Secure system architecture and engineering principles | Yes | `docs/ARCHITECTURE.md` security model |
| 8.28 | Secure coding | Yes | Server-side validation, output escaping, parameterised SQL, CSP |
| 8.29 | Security testing in development and acceptance | Yes | Unit tests (auth, CSRF, XSS escaping), Playwright + axe checks |
| 8.30 | Outsourced development | Partly | If freelancers or AI tools write code: review + tests before merge |
| 8.31 | Separation of development, test and production | Yes | Tests use temp data dirs; Netlify deploy previews before production |
| 8.32 | Change management | Yes | Git branches, small commits, preview deploys |
| 8.33 | Test information | Yes | Tests use fake data only; never real leads |
| 8.34 | Protection of information systems during audit testing | Yes | Audits run on copies/previews, not live client data |
