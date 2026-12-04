# Information security management (ISO/IEC 27001:2022 aligned)

Version 1.0, 2026-12-04. Owner: Amey Parab, A&A Creations. Review every 6 months.

**Status: aligned with ISO/IEC 27001:2022, not certified.** Certification needs an accredited
external audit (Stage 1 + Stage 2) and at least one cycle of internal audit and management review.
Never write "ISO certified" or "ISO compliant" on the website, proposals or invoices. You may say
"our security practices follow ISO/IEC 27001 controls" once this document is kept up to date.

Why it matters today: under the IT Act s.43A and SPDI Rules 2011 rule 8 (in force now), a business
handling personal data must have a documented security programme; ISO/IEC 27001 is one accepted
standard (`docs/research/DPDP-RULES.md` §B4). The DPDP Rules 2025 add "reasonable security
safeguards" duties from 13 May 2027.

## 1. Scope (clause 4.3)

In scope: A&A Creations' web design and software services run by one person: the public website
(Netlify), Studio (local dashboard and its SQLite data on the owner's laptop), client sites A&A
builds or maintains, the A&A Gmail, the GitHub account `AMEY-crypto4`, the domain registrar and
hosting accounts, the owner's laptop and phone.

Out of scope: any employer's systems and data (kept fully separate; no employer data, code,
accounts or devices are used for A&A), client systems A&A does not operate.

## 2. Policy statement (clause 5.2)

A&A Creations protects the confidentiality, integrity and availability of its own and its clients'
information. We collect only the personal data a purpose needs, keep it only as long as needed, give
clients ownership of their accounts and data, use strong authentication everywhere, back up what
matters, and respond quickly and honestly to incidents. These rules apply to the owner and to any
freelancer engaged later.

## 3. Objectives (clause 6.2), measured monthly

| Objective | Measure | Target |
|---|---|---|
| No account compromise | MFA on every account in the asset register | 100% |
| Recoverable data | Studio backup age; tested restore | < 24 h; restore test every quarter |
| Patched systems | Windows/Chrome/Node updates; Dependabot PRs | Within 14 days (critical: 3 days) |
| Timely rights requests | Data-subject requests answered | 100% within 30 days |
| Clean deploys | Security headers + tests pass before every deploy | 100% |

## 4. Roles (clause 5.3, A.5.2)

One person holds every role: owner, security lead, grievance officer, developer. Compensating
controls for no segregation of duties (A.5.3): automated tests and headers checks before deploys,
append-only audit log in Studio, quarterly self-review against this document using the checklist
in §8, and an optional yearly review by an external consultant.

## 5. Risk method (clause 6.1.2)

Likelihood 1–3 × impact 1–3. Score ≥ 6 must be treated within 30 days; 3–4 within 90 days; ≤ 2
accept and monitor. Register: `docs/security/RISK-REGISTER.md`. Re-assess on every new service,
new client type (for example clinics with health data) or incident.

## 6. Core policies (short form)

1. **Accounts and authentication** (A.5.15–5.18, A.8.5): unique password from a password manager
   for every account; MFA (authenticator app, not SMS where possible) on Gmail, GitHub, Netlify,
   domain registrar, Studio. Recovery codes stored offline. Review connected apps quarterly.
2. **Devices** (A.8.1, A.7.7–7.9): Windows with BitLocker, auto-lock after 5 minutes, Microsoft
   Defender on, automatic updates; phone with screen lock and encryption. No client data on shared
   or public computers. Lock screen in public.
3. **Data handling** (A.5.12, A.5.34, A.8.10): classes: Public (website), Internal (pricing
   workbook, playbook), Confidential (leads, clients, invoices, client credentials). Confidential
   data lives only in Studio (local, encrypted disk) or the client's own accounts. Never collect
   Aadhaar, PAN, bank or card numbers of others. Retention per `docs/DATA-MAP.md`; erase on request.
4. **Client credentials** (A.5.17): clients create accounts in their own name and invite A&A; never
   keep client passwords in chats or spreadsheets. If unavoidable, use a password manager share and
   remove access at handover.
5. **Backups** (A.8.13): Studio backs up daily to `studio-data/backups/`; copy the newest backup
   weekly to an encrypted external drive or personal encrypted cloud storage (3-2-1). Test a restore
   every quarter and log it.
6. **Secure development** (A.8.25–8.29, A.8.32): code in git; secrets only in `.env`; dependencies
   pinned with Dependabot; tests, type checks and Playwright checks pass before deploy; strict CSP;
   output escaping; server-side validation; preview deploys before production.
7. **Suppliers** (A.5.19–5.23): only the services in `docs/security/ASSETS-AND-SUPPLIERS.md`. New
   supplier = record purpose, data shared, region, security features, exit plan.
8. **Incidents** (A.5.24–5.28, A.6.8): follow `docs/INCIDENT-RESPONSE.md` (CERT-In 6 hours today).
9. **Continuity** (A.5.29–5.30): code on GitHub, site on Netlify with deploy history, Studio backups
   off-site; a new laptop can be productive within one day (README setup steps).
10. **Logging** (A.8.15–8.17): Studio audit log is append-only; keep provider logs where available;
    device clocks on automatic time (Windows time service).

## 7. Documents in this ISMS

| Document | Purpose |
|---|---|
| `docs/security/ISMS.md` | This file: scope, policy, objectives, roles, method, policies |
| `docs/security/STATEMENT-OF-APPLICABILITY.md` | All 93 Annex A controls: applicable or not, how, where |
| `docs/security/RISK-REGISTER.md` | Risks, scores, treatments, owners, dates |
| `docs/security/ASSETS-AND-SUPPLIERS.md` | Asset inventory and supplier register |
| `docs/INCIDENT-RESPONSE.md` | Incident and breach procedure with templates |
| `docs/DATA-MAP.md` | Personal data inventory, purposes, retention |
| `docs/COMPLIANCE.md` | Public site controls and DPDP mapping |
| `SECURITY.md` | How outsiders report vulnerabilities |

## 8. Quarterly self-review checklist (clauses 9.2, 9.3)

- [ ] MFA still on for every account; no unknown sessions or connected apps
- [ ] Studio backup restored successfully on a test copy (date: ____ )
- [ ] Dependabot PRs merged; `npm audit` reviewed
- [ ] Windows, Chrome, Node updated
- [ ] Leads past retention purged (Studio → Compliance → Retention)
- [ ] Rights requests and grievances all closed within 30 days
- [ ] Risk register reviewed; new risks added
- [ ] Incidents and near-misses reviewed; lessons applied
- [ ] Supplier list current; unused accounts closed
- [ ] Objectives in §3 measured and recorded

## 9. Path to certification (only when a client asks for it)

1. Run this ISMS for 3–6 months with records (backups, reviews, risk updates).
2. Do one internal audit (a freelance ISO 27001 lead auditor or a peer) and a management review.
3. Choose an accredited certification body (NABCB/IAF-accredited), get a quote: costs vary widely
   for micro businesses; budget and timing are owner decisions.
4. Stage 1 (documents) and Stage 2 (evidence) audits; surveillance audits yearly.
