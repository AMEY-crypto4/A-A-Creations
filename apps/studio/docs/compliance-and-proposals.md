# Compliance centre, proposals and agreements

Two Studio tools for the paperwork around client work:

- **Compliance** (sidebar: Tools > Compliance, `#/tools/compliance`) keeps consent records, rights
  requests, retention, the breach log, the quarterly ISMS review and printable compliance documents in one
  place. It is designed to help meet the DPDP Act 2023 and DPDP Rules 2025 and is aligned with ISO/IEC
  27001 practice. It is an engineering aid: not legal advice, and not a certification of anything.
- **Proposals & agreements** (sidebar: Tools > Proposals & agreements, `#/tools/proposals`) turns a client
  and a quote into a proposal, then a service agreement the client accepts by typed name, date and
  "I agree".

Every legal text here (DPA, service agreement, checklists, notice templates) is a **template, not legal
advice; have a lawyer review it before relying on it**. Studio prints that line on every such document.

## Compliance centre

### Overview

What is due, at a glance:

- **Open rights requests**, each with its answer-by date and days left of 30.
- **Open incidents** with their live notice clocks (see Breach log).
- **Due for removal**: how many records are past their retention period, and when you last purged.
- **Consent records**: how many given and withdrawn.
- **Quarterly review** (ISMS §8): the last date each item was done, when the next review is due (every 3
  months), and a form to record a review (date, items ticked, backup restore test date, short notes).

### Consent records

A read-only register of consent evidence from website enquiries and of withdrawal and do-not-contact
events. Filter by purpose, status, lead or client, or search. **Export CSV** downloads the filtered list;
cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet cannot run them as
formulas. Exports are audit-logged (counts only).

**Record withdrawal** (for a lead or client): choose marketing only or "stop all contact", the channel the
request came by and when. Studio sets `marketing_withdrawn_at` (and `do_not_contact` for "stop all
contact"), writes an append-only consent event and an audit entry without the person's details.

### Rights requests

1. **New request**: what they asked for (access, correction, erasure, withdraw consent, nominate,
   grievance), how it arrived (website, email, WhatsApp, phone, in person, post, other), when it was
   received (the 30-day clock starts here) and the phone or email it came from. Never ask for ID documents.
2. The request page lists **matching records**: leads and clients with the same phone or email.
3. **Record check**: how you confirmed who is asking (reply from the contact on file, a code sent to it,
   or a known client). Export, correction and erasure stay locked until this is done.
4. Actions:
   - **Access export**: a JSON file of what Studio holds on the matching records, to send to the person.
   - **Correction**: change the business name, contact name, phone or email on one matching record; the
     log keeps field names only.
   - **Erasure**: **Preview** shows exactly which leads and clients would be deleted, and which clients are
     kept for tax or contract reasons (they have quotes, invoices, payments, projects, proposals or
     agreements). Kept clients have their contact details and notes cleared and are marked do-not-contact.
     Tick "I have checked this list", then **Erase**. The confirm token is valid for 10 minutes and only for
     that exact list; if anything changed, preview again.
   - **Withdraw consent**: the same as Record withdrawal, for every matching record.
5. **Close with a resolution** (done or refused, and what you did). The step log keeps every action with
   counts and record ids, never the person's details.

### Retention

The rules come from `docs/DATA-MAP.md` §4. The periods are proposals for you to confirm; **Change periods**
lets you set each within its allowed range (saved in the setting `compliance.retention_months`).

| Rule | Default | What happens |
| --- | --- | --- |
| Cold leads never converted (`RT-LEAD`) | 6 months | Deleted |
| Enquiries that did not become clients (`RT-ENQ`) | 12 months | Deleted |
| Quotes not accepted (`RT-QUO`) | 12 months | Deleted (never if invoiced) |
| Proposals not accepted (`RT-QUO`) | 12 months after creation | Deleted with their draft agreements |
| Clients with no work or billing (`RT-CLI`) | 24 months | Deleted |
| Closed rights requests, contact details (`RT-DSR`) | 12 months after closing | Name, phone, email, message cleared |
| Closed rights requests (`RT-DSR`) | 36 months after closing | Deleted |
| Consent evidence of erased leads (`RT-CON`) | 48 months after consent | Deleted (see the note below) |
| Closed breach records (`RT-BRE`) | 60 months after closing | Deleted |

1. **Dry run** lists exactly what each rule would remove and logs a dry-run entry (counts only).
2. **Purge** removes that same list after a confirmation dialog. It needs the token from the dry run (10
   minutes) and refuses if the list has changed since. The run log and the audit entry hold counts per rule.
3. Never purged here: invoices and payments (tax records, placeholder 8 years after the financial year;
   your CA confirms), accepted quotes, projects, accepted proposals, agreements and the audit log.

Note: `RT-CON` says "as long as the data exists, plus 3 years". Studio approximates this as 48 months
after consent, for evidence whose lead no longer exists. Withdrawal events (`consent_events`) are not purged
yet.

### Breach log

**New incident**: a short title, when it was detected, and when you **became aware of a personal data
breach** (every clock starts there), A&A's role (fiduciary for its own data, processor for a client's), the
client if processor, data categories, systems, the **number** of people affected (never a list of names),
and whether CERT-In reporting applies.

The incident page shows one row per notice, each with a live clock and a tick box:

| Notice | Deadline | Applies |
| --- | --- | --- |
| CERT-In report | 6 hours | In force today (CERT-In Directions 2022), unless you untick it |
| Data Protection Board, first report | Without delay | Fiduciary incidents, from 13 May 2027 |
| Data Protection Board, detailed report | 72 hours (an extension request time can be recorded) | Fiduciary incidents, from 13 May 2027 |
| Affected people told | Without delay | Fiduciary incidents, from 13 May 2027 |
| Client told | 24 hours (A&A's DPA, a contract figure) | Processor incidents |

Ticking a box records the time sent (or set "Sent earlier?" first). Clocks show time left, overdue time,
"Not in force yet" or "Not needed". They tick once a second only while the page is the open tab, the window
is visible and the clock is on screen. Templates A to D (affected person, Board detailed report, CERT-In,
client) are filled from the record; replace every `{{...}}` and send them yourself. Studio sends nothing.

**Close** needs "what we learned and changed" (lessons). Add new risks to
`docs/security/RISK-REGISTER.md`. A closed incident can be reopened.

### Documents

Printable (Print / Save as PDF) and filled from the business profile and the chosen client:

- **Data Processing Agreement** (client): A&A as processor, the client as fiduciary, 24-hour breach notice,
  sub-processors, return and deletion, courts at Mumbai.
- **Website handover pack** (client): accounts in the client's name, access removed, backups, the client's
  own DPDP duties.
- **Pre-launch DPDP checklist** (client): notice, consent, rights contact, security; clinics get a
  sensitive-health-data item.
- **ISMS quarterly review sheet**: the ISMS §8 items with the last-done dates from Studio.

## Proposals

1. Start from a quote (**Proposal** on the quote page), from the client page (**New proposal**) or from
   Tools > Proposals & agreements. Without a quote you type one fee.
2. Edit the cover title and delivery time, **the client's problem in their own words**, scope, timeline
   milestones, what is not included, the care plans to offer (monthly, from the price list), why A&A (only
   statements that are true for this job; no invented numbers or reviews) and next steps.
3. The price is a snapshot in paise taken from the quote when you save: lines, discount, GST if any, total
   in words, a 50% deposit (rounded to the rupee) and the balance before go-live.
4. **Save draft** gives the next number (`AA-P-0001`). **Mark sent** locks that version: later edits make
   version 2, 3 and so on. Status: draft, sent, accepted (with the date) or declined. Only a draft that was
   never sent can be deleted; its number is not reused.
5. **Print / PDF** shows the proposal with a QR code that opens WhatsApp to A&A's number with the text
   "I accept proposal AA-P-0001 (version 1) for ₹... I agree to the terms. Name: ___ Date: ___".

## Service agreements

**Make agreement** on a proposal creates `AA-SA-0001` with 16 clauses adapted to India from the 13 legacy
clauses: scope, timeline, fees (50% deposit, optional late fee capped at 3% a month, default none), client
responsibilities, revisions, independent contractor, hosting and accounts in the client's name,
confidentiality, data protection (DPDP roles, refers to the DPA), IP passing on full payment, a 30-day
bug-fix warranty, liability capped at fees paid, force majeure, cancellation, governing law India with
courts at Mumbai, and acceptance as an electronic record under the IT Act 2000 (section 10A). Aadhaar e-sign
is not used.

Edit the terms (revision rounds, warranty days, feedback days, notice period, late fee, delivery, client
signatory, portfolio permission), print it with signature blocks, then **Record acceptance**: the name the
client typed, the date, how it was given (WhatsApp, email, paper, in person) and the "I agree" tick.
Accepting the agreement also accepts the proposal version it refers to. The accepted text is stored as a
frozen snapshot with its SHA-256; the database refuses any later change or deletion of that agreement.

## Safety rules (cannot be switched off)

- Owner-only: every API route needs a signed-in session; every change needs the `X-Studio: 1` header
  (CSRF). Input is validated on the server; SQL is parameterised; output is escaped.
- Erasure and the retention purge need a preview first and a signed confirm token (HMAC, 10 minutes,
  bound to the action, the target and the exact list). A missing or malformed token is refused (400); an
  expired one or a changed list is refused (409).
- The audit log gets counts and record ids only, never names, phones, emails or typed signatures.
- Consent events, rights-request steps and retention runs are append-only (database triggers). A sent
  proposal version and an accepted agreement cannot be changed.

## Data kept

Tables from migration `010_compliance_proposals.sql`: `consent_events`, `dsr_actions`, `breaches`,
`retention_runs`, `reviews`, `proposals`, `proposal_versions`, `agreements`, plus new columns on
`dsr_requests` (`channel`, `verified_at`, `verification_method`, `scrubbed_at`). What each holds and how
long it is kept: `docs/DATA-MAP.md` section 3n.

## For the owner to do

- Have a lawyer review the DPA, the service agreement, the handover pack, the checklist and the breach
  notice templates before using them with clients.
- Confirm the retention periods (DATA-MAP §4), and with your CA the tax-record period (placeholder 8 years).
- Fill the legal name, Udyam number and Grievance Officer name in the business profile; documents show
  placeholders until then.
- Decide how long withdrawal events (`consent_events`) are kept; Studio does not purge them yet.
- Record a quarterly review every 3 months (Compliance > Overview).
