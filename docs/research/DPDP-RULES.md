# DPDP Act 2023 and DPDP Rules 2025: where the law stands

**Research note, engineering use only, not legal advice.**

- Accessed: 2026-11-22 (all sources below were read or searched on this date).
- Purpose: give the A&A Creations rebuild a checked list of legal duties, dates and numbers, so that
  docs/COMPLIANCE.md, docs/INCIDENT-RESPONSE.md and the Studio compliance centre can be built on facts.
- Scope: the law only. This note makes no claims about the legacy code in `legacy/site-v1/`.
- A lawyer must confirm everything here before A&A relies on it. Section C lists the open questions.

How to read the markers:

| Marker | Meaning |
|---|---|
| `[n]` | Source number in the list at the end. |
| (secondary source) | The fact comes only from a law firm, tracker or news site, not from a government document. |
| (secondary source, search summary only) | I saw the claim only in a search-engine summary. I did not open the page. |
| UNCONFIRMED | I could not confirm this. Treat it as a lead, not a fact. |

Where this note says "the Gazette copy", it means the official Gazette PDF of the Rules, read from the
Data Protection Board portal [1]. I checked the key numbers (72 hours, 48 hours, one year, 90 days,
18 months, user thresholds) against that file's text.

---

## Status today (2026-11-22)

Short version: almost none of the duties that bind an ordinary business are in force yet. They start
on **13 May 2027** (172 days from today). Today, A&A's data handling is governed mainly by the
IT Act s.43A with the SPDI Rules 2011, and by the CERT-In Directions of 28 April 2022.

| Obligation | Provision | In force from | In force today? | Source |
|---|---|---|---|---|
| Definitions | Act s.2; Rule 2 | 13 Nov 2025 | Yes | [2], [1] Rule 1(2), [8] |
| Data Protection Board set up (body corporate, procedure) | Act ss.18-26; Rules 17-21 | 13 Nov 2025 | Yes, but no Chairperson or Member appointed as of the last report found | [2], [1], [13], [21] |
| Power to amend Schedule, remove difficulties, make rules | Act ss.35, 38-43 | 13 Nov 2025 | Yes | [2] |
| RTI Act amendment; TRAI Act amendment | Act s.44(1), s.44(3) | 13 Nov 2025 | Yes | [2] |
| Consent Manager registration | Act s.6(9); Rule 4; First Schedule | 13 Nov 2026 | Yes | [2], [1] Rule 1(3), [8] |
| Board inquiry into breach of a Consent Manager's registration condition | Act s.27(1)(d) | 13 Nov 2026 | Yes | [2], [8] |
| B1 Notice | Act s.5; Rule 3 | 13 May 2027 | No | [2], [1] Rule 1(4), [8] |
| B2 Consent (other than CM registration) | Act s.6(1)-(8), (10) | 13 May 2027 | No | [2], [8] |
| B3 Legitimate uses | Act s.7 | 13 May 2027 | No | [2] |
| B4 Reasonable security safeguards | Act s.8(5); Rule 6 | 13 May 2027 | No | [2], [1] |
| B5 Breach intimation to Board and each person affected | Act s.8(6); Rule 7 | 13 May 2027 | No | [2], [1] |
| B6 Retention and erasure; one-year log floor | Act s.8(7), (8); Rule 8; Third and Seventh Schedules | 13 May 2027 | No | [2], [1] |
| B7 Published contact person; grievance mechanism | Act s.8(9), (10); Rule 9; Rule 14(3) | 13 May 2027 | No | [2], [1] |
| B8 Rights of Data Principals | Act ss.11-14; Rule 14 | 13 May 2027 | No | [2], [1], [8] |
| B9 Children and persons with disability | Act s.9; Rules 10-12; Fourth Schedule | 13 May 2027 | No | [2], [1] |
| B10 Cross-border transfer | Act s.16; Rule 15 | 13 May 2027 | No. No country has been restricted (secondary source) | [2], [1], [22] |
| B11 Processor only under a valid contract | Act s.8(1), (2) | 13 May 2027 | No | [2] |
| B12 Significant Data Fiduciary duties | Act s.10; Rule 13 | 13 May 2027 | No. None notified (secondary source) | [2], [1], [23] |
| B13 Penalties; complaints to Board; appeals | Act ss.27 (except (1)(d)), 28-34; Schedule | 13 May 2027 | No | [2], [8] |
| B14 Omission of IT Act s.43A and s.87(2)(ob) | Act s.44(2) | 13 May 2027 | No. So **s.43A and the SPDI Rules 2011 still apply today** | [2], [5] p.20, [15] |
| B14 CERT-In Directions (6-hour reporting, 180-day logs in India, point of contact) | IT Act s.70B(6); Directions No. 20(3)/2022-CERT-In | 60 days after 28 Apr 2022 (late June 2022) | Yes | [14] |

---

## A. Commencement

### A1. When the Rules were notified

| Item | Fact | Source |
|---|---|---|
| Rules | Digital Personal Data Protection Rules, 2025, **G.S.R. 846(E)**, dated **13 November 2025**, made under Act s.40(1) and (2) | [1] English p.24 |
| Gazette issue | Gazette of India, Extraordinary, Part II, Section 3(i), **No. 760**, dated Thursday 13 November 2025. Gazette code CG-DL-E-**14112025**-267650 | [1] |
| Draft | G.S.R. 02(E), 3 January 2025, 45 days for comments | [1] p.24 |
| Commencement of Act provisions | **G.S.R. 843(E)**, 13 November 2025, Gazette No. 757 (code CG-DL-E-14112025-267647). Digital signature on the file is dated 14 Nov 2025 | [2] |
| Board established | Separate notification of 13 Nov 2025, said to be G.S.R. 844(E). A further notification fixed the number of Members, said to be G.S.R. 845(E). The Lok Sabha answer says the Board is a Chairperson and four Members [13]; the PIB backgrounder says "four members" [10]. The GSR numbers are from a secondary source; the documents themselves are listed on India Code and the Board portal | [6], [7], [16] (secondary source), [13] |
| Corrigendum | **G.S.R. 892(E)**, 10 December 2025, Gazette No. 806 of 11 Dec 2025. Eight typing fixes. The one that matters: in Rule 1(3) and 1(4), "of this Gazette" now reads "in the Official Gazette". No date or duty changed | [3] |
| Removal of Difficulties Order | **S.O. 5458(E)**, dated 5 October 2026, Gazette No. 5248 of 6 Oct 2026, made under Act s.43(1). In s.9(1) it inserts "of" so the clause reads "child or of a person with disability". In s.10(2)(c)(ii) it changes "audit" to "data audit". The Order calls both changes textual and editorial. No date moved | [4] |

**Date conflict (13 or 14 November).** The Gazette is dated 13 November 2025 [1], [2]. The PIB release
of 14 November [9] and the PIB backgrounder of 17 November [10] say the Rules were notified on
14 November. Later government documents use 13 November: PIB 3 Dec 2025 [11], PIB 5 Aug 2026 [12],
the Lok Sabha answer of 12 Aug 2026 [13], and the Board's own FAQ [8]. The Gazette code and the signature
suggest the issue was uploaded on 14 November. One law firm says it was published on 14 November [27]
(secondary source, search summary only). **Engineering decision: plan to the earlier date, 13 May 2027.**

### A2. The phased schedule

| Phase | Date | Act provisions | Rules | Source |
|---|---|---|---|---|
| 1 | On publication: **13 Nov 2025** | s.1(2), s.2, ss.18-26, s.35, ss.38-43, s.44(1), s.44(3) | Rules 1, 2, 17-21 | [2], [1] Rule 1(2), [8] |
| 2 | One year after: **13 Nov 2026** | s.6(9), s.27(1)(d) | Rule 4 (Consent Managers) | [2], [1] Rule 1(3), [8] |
| 3 | Eighteen months after: **13 May 2027** | ss.3-5, s.6(1)-(8) and (10), ss.7-17, s.27 except (1)(d), ss.28-34, ss.36-37, s.44(2) | Rules 3, 5-16, 22, 23 | [2], [1] Rule 1(4), [8] |

The Board FAQ, last updated 13 Nov 2026, gives the same three dates and says phase 3 covers notice and
consent, Data Fiduciary duties, rights and duties of Data Principals, grievance redressal, complaints
to the Board, penalties and appeals [8].

### A3. What is in force today and what starts later

- **In force today:** definitions; the Board as a legal body; Board procedure rules; Consent Manager
  registration and its conditions; the RTI and TRAI amendments; power to remove difficulties [2], [8].
- **Not in force until 13 May 2027:** every duty A&A cares about: notice, consent, legitimate uses,
  security safeguards, breach intimation, retention and erasure, contact person, grievance redressal,
  rights, children, cross-border, processors, penalties [2], [8].
- **Still in force today and until 13 May 2027:** IT Act s.43A and the SPDI Rules 2011, because
  their removal (Act s.44(2)) is a phase 3 provision [2], [5] p.20.
- **In force today and not touched by the DPDP Act:** CERT-In Directions of 28 April 2022 [14].

### A4. What changed in 2026

| Date | Event | Status | Source |
|---|---|---|---|
| Jan 2026 | MeitY consulted on cutting the 18-month window to 12 months. Reports differ on whether this covered all Data Fiduciaries or only Significant Data Fiduciaries | **Not notified.** Government documents from Aug 2026 still say "eighteen-month transition period" [12], [13]. The Board FAQ of Nov 2026 still says 13 May 2027 [8] | [18], [19], [20] (secondary source, search summary only) |
| 16 Feb 2026 onward | Supreme Court petitions against Act s.44(3) (RTI amendment). No stay. Referred to a larger bench. Heard again 7 Aug 2026; government reply awaited | Pending. Affects RTI, not A&A's duties | [24] (secondary source, search summary only) |
| 6 May 2026 | MeitY invited applications for Board Chairperson and four Members | Done | [16], [17] (secondary source) |
| 6 Jun 2026 | Recruitment advertisement in Employment News | Done | [13] |
| 12 Aug 2026 | Lok Sabha answer: Board to have Chairperson and four Members via a search-cum-selection committee; advertisement published 6 June 2026. The answer names no appointee | Board not staffed at that date | [13] |
| 6 Oct 2026 | Removal of Difficulties Order, S.O. 5458(E) (see A1) | In force | [4] |
| 13 Nov 2026 | Rule 4 in force. Board portal at **dpbi.gov.in** takes Consent Manager applications. Portal lists no Chairperson or Members. The domain `dpb.gov.in` does not resolve | Live | [7], [8] |
| Nov 2026 | No Chairperson or Member appointed, per trackers. One blog claims an appointment on 6 June 2026; no government source supports it | UNCONFIRMED either way; the government sources found name nobody | [21] (secondary source, search summary only), [13], [7] |
| To date | No country restricted under s.16; no Significant Data Fiduciary notified; no startup exemption under s.17(3) | UNCONFIRMED (no government notice found; trackers say none) | [22], [23] (secondary source, search summary only) |

Official FAQs: the only official FAQ found is the Board portal FAQ [8]. It covers the phases, rights,
breach definition and Consent Managers. I found no MeitY FAQ on the Rules (UNCONFIRMED that none exists).

---

## B. Obligations

Roles used below:

- **A&A as Data Fiduciary:** A&A decides why and how data is processed [5] s.2(i). This covers its own
  website forms, enquiries by email and WhatsApp, the Studio CRM, client billing contacts, and Studio users.
- **A&A as Data Processor:** A&A processes data on behalf of a client who is the Fiduciary [5] s.2(k).
  This covers client sites or tools where A&A hosts or operates the database or form backend.
  If A&A only builds a site and hands it over with no access to data, it may not be a processor at all
  (see C6).

Most duties in the Act fall on the **Data Fiduciary**. The Act gives a processor almost no direct duties.
The fiduciary stays responsible for what its processor does [5] s.8(1), and must pass duties down by
contract. So for client sites, A&A's duties come mainly through the contract with the client.

---

### B1. Notice

| Item | Detail |
|---|---|
| Provisions | Act s.5(1), (2), (3) [5] pp.4-5; Rule 3 [1] pp.24-25 |
| What it requires | Every request for consent must come with, or after, a notice. The notice must: stand on its own, apart from any other information (Rule 3(a)); use clear and plain language; list the personal data item by item; state each specific purpose and describe the goods, services or uses the processing enables (Rule 3(b)); give the specific link to the website or app, and any other means, by which the person can (i) withdraw consent as easily as she gave it, (ii) exercise her rights, and (iii) complain to the Board (Rule 3(c)) |
| Language | The person must have the option to read the notice in English or in any language in the Eighth Schedule to the Constitution (s.5(3)). The same applies to every consent request (s.6(3)) [5] p.5 |
| Old data | For consent given before 13 May 2027, the fiduciary must send a notice "as soon as reasonably practicable" after that date and may keep processing until the person withdraws (s.5(2)) [5] pp.4-5 |
| Timeline | From 13 May 2027 [2] |
| Today | SPDI Rules 2011 rule 4 requires a published privacy policy (types of data, purpose, disclosure, security practices) and rule 5(3) requires telling the person the purpose, the recipients, and the name and address of the collecting and retaining agency [15] |
| A&A as Fiduciary | Yes: every form, chat intake and Studio sign-up |
| A&A as Processor | Duty is the client's. A&A supplies the notice text in the client handover pack and renders it on the client site |

**Controls this implies for A&A**

- A notice registry: each notice has an id, version, language, effective date, SHA-256 of its text, and
  the list of data items and purposes it covers.
- Notice shown at the point of collection, not only in a footer link. It must make sense on its own.
- Each notice carries three working links: withdraw consent, exercise rights, complain to the Board.
  The Board does not take complaints against Data Fiduciaries until 13 May 2027 [8], so the Board link is
  `TODO(real-content)` until the Board publishes a complaint route.
- Content structured so Hindi and Marathi versions can be added, with the language recorded per consent.
- Data items in the notice generated from the same field list as the form, so they cannot drift apart.
- A one-time job before 13 May 2027 to send a s.5(2) notice to everyone whose data was collected
  before that date, or to delete that data.
- Today: publish a privacy policy that meets SPDI rule 4 [15].

---

### B2. Consent

| Item | Detail |
|---|---|
| Provisions | Act s.4(1), s.6 [5] pp.4-6; Rule 3(c)(i) [1] |
| What it requires | Consent must be free, specific, informed, unconditional and unambiguous, given by a clear affirmative action, limited to the data needed for the specified purpose (s.6(1)). Any part of a consent that breaks the law is void to that extent (s.6(2)). The request must be in clear and plain language, offer English or an Eighth Schedule language, and give the contact of the person who handles rights requests (s.6(3)). The person may withdraw at any time, as easily as she gave it (s.6(4)). After withdrawal the fiduciary must stop, and make its processors stop, within a reasonable time, unless law requires otherwise (s.6(6)). Withdrawal does not make earlier processing unlawful (s.6(5)). A person may use a Consent Manager (s.6(7)). **If challenged, the fiduciary must prove that notice was given and consent was given (s.6(10))** |
| Timeline | From 13 May 2027 (s.6(9) on Consent Manager registration is in force since 13 Nov 2026) [2] |
| Today | SPDI rule 5(1): written consent (letter, fax or email) before collecting sensitive personal data such as passwords or financial details; rule 5(7): option not to provide data and to withdraw consent [15] |
| A&A as Fiduciary | Yes |
| A&A as Processor | The client must hold the consent. A&A must stop processing when the client passes on a withdrawal (s.6(6)) |

**Controls this implies for A&A**

- One separate, unticked checkbox per purpose. Marketing consent never bundled with service consent.
- Consent record per submission (needed to meet the s.6(10) burden of proof): `consent_id`,
  `notice_id`, `notice_version`, `notice_sha256`, `purpose_ids[]`, `language`, `channel`
  (web form, WhatsApp, email), `form_id`, `subject_hash` (keyed hash of email or phone), `given_at`
  (UTC, NTP-synced clock), `checkbox_state_at_submit`, `withdrawn_at`, `withdrawal_channel`.
- Records are append-only. A withdrawal adds an event; it never edits the original record.
- Withdrawal on the same channel and with the same effort as giving consent: a one-click link in every
  email, a withdraw form on the site, and a reply keyword on WhatsApp.
- On withdrawal: stop processing, push the withdrawal to every processor and tool, and start the erasure
  clock (B6).
- Store no more data than each purpose needs. Data map field list drives both the form and the notice.

---

### B3. Legitimate uses without consent

| Item | Detail |
|---|---|
| Provision | Act s.4(1)(b), s.7 [5] pp.6-7 |
| What it allows | Processing without consent for listed uses. The one that matters for A&A is s.7(a): the person **voluntarily gave the data for a specified purpose** and has not said she does not consent to that use. The Act's own example: a person messages a real estate broker asking for help finding a rented flat; the broker may use her data to reply with options, and must stop when she says she no longer needs help. Other uses (s.7(b)-(i)) cover the State, legal duties, court orders, medical emergencies, disasters and employment |
| Limits | Rights to access, correction and erasure still apply to data held under s.7(a) (ss.11(1), 12(1) refer to it) [5] pp.9-10. The notice duty in s.5 is tied to consent requests, but "specified purpose" is defined as the purpose in the notice (s.2(za)) [5] p.3. See C4 |
| Timeline | From 13 May 2027 [2] |
| A&A as Fiduciary | Likely covers replying to an enquiry someone sent on their own. UNCONFIRMED; lawyer to confirm (C4) |
| A&A as Processor | Client's decision |

**Controls this implies for A&A**

- Tag each stored record with its lawful basis: `consent` or `legitimate_use_7a`.
- For `legitimate_use_7a`, the purpose is limited to answering that enquiry. No follow-up marketing
  without a separate consent.
- A "stop contacting me" action ends the 7(a) purpose and starts the erasure clock.
- Show the notice anyway, so the specified purpose is written down.

---

### B4. Reasonable security safeguards

| Item | Detail |
|---|---|
| Provisions | Act s.8(5) [5] p.7; Rule 6 [1] p.26 |
| What it requires | Protect personal data held by the fiduciary or by its processor with reasonable safeguards to prevent a breach. At minimum (Rule 6(1)): (a) encryption, obfuscation, masking or virtual tokens; (b) access control on the computer resources of the fiduciary and processor; (c) visibility of access through logs, monitoring and review, so that unauthorised access can be detected, investigated and fixed; (d) measures to keep processing going if data is lost or damaged, for example backups; (e) **keep those logs and personal data for one year** for detection, investigation and recovery, unless another law says otherwise; (f) a security clause in the contract with each processor; (g) technical and organisational measures to make all this work |
| Timeline | From 13 May 2027 [2] |
| Today | SPDI rule 8: a documented information security programme and policies with managerial, technical, operational and physical controls. ISO/IEC 27001 is one accepted standard; it is not mandatory. The fiduciary must be able to show these controls after a breach [15]. CERT-In: 180-day logs in India (B14) [14] |
| Penalty | Up to ₹250 crore (Schedule item 1) [5] p.21 |
| A&A as Fiduciary | Yes |
| A&A as Processor | Yes in practice: the client must put Rule 6(1)(f) security terms in its contract with A&A, and Rule 6(1)(b) covers the processor's systems |

**Controls this implies for A&A**

- Encryption in transit (HTTPS, HSTS) and at rest (managed). Field-level encryption for any sensitive field.
- Access control: Row Level Security default-deny, MFA for Studio, least-privilege keys, role-based access.
- Append-only audit log of every read, export and change of personal data, and of every admin action.
- Monitoring: alerts on unusual export volume, failed logins and RLS denials. A weekly log review task.
- Backups with a tested restore, recorded in a restore log.
- Log retention: keep security and access logs for at least **one year** (Rule 6(1)(e), Rule 8(3)), and
  at least **180 days inside India** (CERT-In, today). Check each free-tier provider's own log retention;
  it may be far shorter than this, which would mean exporting logs to storage A&A controls
  (UNCONFIRMED per provider).
- Logs hold keyed hashes or ids, not plain personal data, wherever the purpose allows.
- A written information security policy (needed today under SPDI rule 8).
- Security terms in every processor contract (A&A with its vendors; clients with A&A).

---

### B5. Personal data breach intimation

| Item | Detail |
|---|---|
| Provisions | Act s.2(u) (definition), s.8(6) [5] pp.3, 7; Rule 7 [1] p.26 |
| What counts | Any unauthorised processing, or accidental disclosure, acquisition, sharing, use, alteration, destruction or loss of access, that compromises confidentiality, integrity or availability [5] s.2(u). **There is no size or risk threshold in Rule 7.** Every breach is reportable |
| To each affected person (Rule 7(1)) | **Without delay**, to the best of the fiduciary's knowledge, concise, clear and plain, through her user account or any contact mode she registered. Contents: (a) what happened: nature, extent, timing; (b) likely consequences for her; (c) what the fiduciary has done and is doing to reduce risk; (d) steps she can take to protect herself; (e) business contact of a person who can answer her questions |
| To the Board, first report (Rule 7(2)(a)) | **Without delay**: nature, extent, timing and location of the breach, and likely impact |
| To the Board, detailed report (Rule 7(2)(b)) | **Within 72 hours of becoming aware**, or a longer period the Board allows on a written request: (i) updated detailed description; (ii) broad facts on events, circumstances and reasons; (iii) mitigation done or proposed; (iv) any findings on who caused it; (v) remedial steps to prevent repeat; (vi) a report on the notices sent to affected persons |
| How to report to the Board | Not yet known. The Board portal today handles only Consent Managers [7], [8]. UNCONFIRMED |
| Timeline | From 13 May 2027 [2] |
| Today | CERT-In: report listed cyber incidents, including "Data Breach" and "Data Leak", **within 6 hours** of noticing them, by email incident@cert-in.org.in, phone 1800-11-4949 or fax 1800-11-6969 [14] |
| Penalty | Up to ₹200 crore for failing to notify the Board or affected persons (Schedule item 2) [5] p.21 |
| A&A as Fiduciary | Yes, both duties |
| A&A as Processor | The client must notify. The Act sets no processor-to-client deadline, so A&A's contract must set one short enough for the client to act "without delay" |

**Controls this implies for A&A**

- A breach log table: `incident_id`, `detected_at`, `aware_at` (the 72-hour clock starts here),
  `reported_cert_in_at`, `board_initial_at`, `board_detailed_due_at` (= `aware_at` + 72h),
  `board_detailed_at`, `extension_requested_at`, `persons_affected_count`, `data_items[]`,
  `systems[]`, `cause`, `actor_findings`, `mitigation`, `remediation`, `principal_notices_sent_at`,
  `client_notified_at` (processor cases), `closed_at`.
- Three timers shown in Studio: CERT-In 6h (today), Board "without delay", Board 72h.
- Templates with the exact Rule 7 fields: one for affected persons (items a-e), one for the Board first
  report, one for the Board 72-hour report (items i-vi), one for CERT-In, one processor-to-client notice.
- Every person's registered contact channel stored, so notices can go out quickly.
- A request-for-extension template to the Board, in writing.
- In every DPA where A&A is processor: A&A notifies the client of a breach within a fixed short time
  (for example 24 hours). This number is an A&A design choice, not a legal figure.
- Clocks on all systems synced to NIC or NPL NTP servers, or a source traceable to them (CERT-In
  direction (i)) [14], so the timestamps hold up.

---

### B6. Retention and erasure

| Item | Detail |
|---|---|
| Provisions | Act s.8(7), (8), (11) [5] pp.7-8; Rule 8 [1] p.27; Third Schedule [1] pp.35-36; Seventh Schedule [1] pp.40-41 |
| General rule (s.8(7)) | Unless a law requires keeping it, erase personal data when the person withdraws consent, or as soon as it is reasonable to assume the purpose is no longer served, whichever is earlier. Make processors erase what you gave them |
| Deemed end of purpose (s.8(8), Rule 8(1)) | A purpose is deemed over if the person neither contacts the fiduciary for that purpose nor uses her rights for a prescribed period. The Rules prescribe a period only for three classes (Third Schedule): e-commerce entities with **2 crore or more** registered users in India; online gaming intermediaries with **50 lakh or more**; social media intermediaries with **2 crore or more**. For them: **three years** from the person's last contact or use of rights, or from commencement of the Rules, whichever is latest. Account access and stored-value tokens are excluded |
| Pre-erasure notice (Rule 8(2)) | For those three classes: tell the person **at least 48 hours** before erasure that data will be erased unless she logs in or makes contact |
| One-year floor (Rule 8(3)) | **Every** fiduciary must keep the personal data, the associated traffic data and the processing logs for **at least one year from the date of processing**, for the Seventh Schedule purposes (State use for security, State functions under law, assessment for Significant Data Fiduciary status), then erase them unless another law needs longer. This applies to processing by its processors too. The Rule's example says an e-book shop must keep order data and logs for a year even if the buyer deletes her account |
| Timeline | From 13 May 2027 [2] |
| Today | SPDI rule 5(4): do not keep sensitive personal data longer than needed for the lawful purpose or than another law requires [15]. CERT-In: 180-day rolling logs in India [14] |
| A&A as Fiduciary | s.8(7) and Rule 8(3) apply. A&A is not in a Third Schedule class, so no prescribed inactivity period applies; A&A must set its own |
| A&A as Processor | Must erase when the client says so (s.8(7)(b)); must keep logs for a year if the client's contract requires it (Rule 8(3) example 2) |

**Controls this implies for A&A**

- Retention table, one row per data category: purpose, lawful basis, retention period (owner to confirm),
  trigger event, other-law hold (if any), erase method.
- Two clocks per record: the **purpose clock** (erase when the purpose ends or consent is withdrawn) and
  the **one-year floor** (Rule 8(3)). When the purpose clock fires before the floor, move the record to
  a restricted hold store (encrypted, access-logged, no normal use) until the floor passes, then hard
  delete. A lawyer must confirm this approach (C5).
- Nightly purge job with a dry-run mode, a run log and a count of rows erased per table.
- Erasure fans out to processors and to backups (or backups age out on a documented cycle).
- Optional: copy the 48-hour pre-erasure email pattern for long-lived accounts. Not required for A&A.
- Inactivity defined as "the person has not started contact with us" (s.8(11)), not "we have not
  contacted them".

---

### B7. Contact details and grievance officer

| Item | Detail |
|---|---|
| Provisions | Act s.6(3), s.8(9), s.8(10), s.13(2) [5] pp.5, 8, 10; Rule 9 [1] p.27; Rule 14(3) [1] p.30 |
| What it requires | Publish prominently on the website or app the **business contact information** of the Data Protection Officer (only Significant Data Fiduciaries must have one) or of a person who can answer questions about processing. **Repeat that contact in every reply** to a rights request (Rule 9). Set up an effective grievance mechanism (s.8(10)). Publish on the website the period for responding to grievances, which may not exceed **90 days**, and use measures that make the system meet it (Rule 14(3)). The Act gives the person a right to readily available grievance redressal and requires her to use it before going to the Board (s.13) |
| Wording issue | Rule 14(3) reads awkwardly in the Gazette copy and was not fixed by the corrigendum [1], [3]. PIB reads it as a 90-day maximum for access, correction, updating and erasure requests [9], [10]. The Board FAQ applies "not exceeding 90 days" to Consent Manager grievances [8]. See C3 |
| Timeline | From 13 May 2027 [2] |
| Today | SPDI rule 5(9): designate a **Grievance Officer**, publish **his name and contact details** on the website, and resolve grievances **within one month** of receipt [15] |
| A&A as Fiduciary | Yes, both today (SPDI) and from 13 May 2027 |
| A&A as Processor | The client publishes its own contact. A&A puts it into the client site and handover pack |

**Controls this implies for A&A**

- A Grievance Redressal page with the named officer (owner must supply: `TODO(real-content)`), email
  aacreations114119201@gmail.com, phone/WhatsApp +91 8454 021 541, and the stated response time.
- State a response time of **30 days**. It meets SPDI's one month today and the 90-day cap later.
- Contact block injected automatically into every DSR and grievance reply (Rule 9).
- Grievance tickets with received date, due date, status history and a closing note.
- Escalation text telling the person she may complain to the Board after using this route (s.13(3)),
  once the Board accepts complaints.

---

### B8. Data Principal rights

| Right | Provision | What the fiduciary must do |
|---|---|---|
| Access | s.11 [5] p.9 | On request, give (a) a summary of the personal data processed and the processing activities; (b) the **identities of all other Data Fiduciaries and Data Processors** it was shared with, and what was shared; (c) other prescribed information. Applies to data held on consent or under s.7(a) |
| Correction, completion, updating | s.12(1)-(2) [5] p.10 | Correct inaccurate or misleading data, complete incomplete data, update data |
| Erasure | s.12(3) [5] p.10 | Erase on request unless needed for the specified purpose or required by law |
| Grievance redressal | s.13 [5] p.10 | Provide readily available means; respond within the prescribed period; person must use it before going to the Board |
| Nomination | s.14 [5] p.10 | Let the person nominate someone to use her rights on her death or incapacity. Rule 14(4) allows one or more nominees [1] p.30 |
| Withdraw consent | s.6(4) [5] p.5 | As easy as giving it (B2) |
| Duties of the person | s.15 [5] p.10 | No impersonation, no false or frivolous complaints, only authentic information when asking for correction. Penalty up to ₹10,000 (Schedule item 5) [5] p.21 |

How the Rules require them to be published and handled (Rule 14 [1] pp.29-30):

- Publish prominently on the website or app: (a) how to make a request; (b) what identifier (username,
  email, mobile number, application number and so on) the fiduciary needs to identify the person (Rule 14(1), (5)).
- The person makes the request to the fiduciary she gave consent to, using those means (Rule 14(2)).
- Respond within the published period, **not exceeding 90 days** (Rule 14(3); PIB reading [9], [10]).
- Mention the Rule 9 contact in every response.

Timeline: from 13 May 2027 [2]. Today: SPDI rule 5(6) lets people review and correct their data [15].
A&A as Fiduciary: yes. As Processor: the client answers; A&A must help it find, export, correct and erase.

**Controls this implies for A&A**

- DSR workflow in Studio. Types: `access`, `correct`, `complete`, `update`, `erase`, `withdraw`,
  `nominate`, `grievance`. Fields: `received_at`, `channel`, `identifier_used`, `verified_at`,
  `verification_method`, `due_at`, `status`, `actions[]`, `responded_at`, `response_ref`.
- `due_at` = `received_at` + 30 days (internal target; legal cap 90 days). Alerts at day 20 and day 28.
- Identity check by a one-time code to the email or phone already on file. Do not ask for ID documents.
- Access-report generator that lists every processor and recipient by name (needs the processor register
  from B11 and the data map).
- Nominee record: nominee name, contact, relationship (optional), date, and the event that activates it.
- Request log is append-only and kept as evidence.
- Published "Your rights" section: how to ask, what identifier to give, response time.

---

### B9. Children and persons with disability

| Item | Detail |
|---|---|
| Provisions | Act s.2(f), s.9 [5] pp.2, 8 (as amended by [4]); Rules 10, 11, 12 [1] pp.27-29; Fourth Schedule [1] pp.36-38 |
| Who is a child | Anyone who has **not completed 18 years** [5] s.2(f) |
| What it requires | Before processing any child's data, get **verifiable consent of a parent** (or lawful guardian). The same applies to a person with disability who has a lawful guardian (s.9(1), as amended by [4]). No processing likely to harm a child's well-being (s.9(2)). **No tracking, behavioural monitoring or targeted advertising directed at children** (s.9(3)) |
| How (Rule 10) | Use technical and organisational measures. Check that the person claiming to be the parent is an identifiable **adult** (18+), using either reliable identity and age details the fiduciary already holds, or details given voluntarily by the person or through a virtual token from an authorised entity, including a DigiLocker service provider |
| Disability (Rule 11) | Check that the guardian was appointed by a court, a designated authority under the RPwD Act 2016, or a local level committee under the National Trust Act 1999 |
| Exemptions (Rule 12, Fourth Schedule) | s.9(1) and (3) do not apply to: clinical establishments and healthcare professionals (health services only); allied healthcare professionals; educational institutions (tracking and behavioural monitoring for education or safety only); crèches and day care; school transport (location tracking only). Purposes exempted include creating an email-only account, real-time location for safety, blocking harmful content, and **confirming that a person is not a child** |
| Timeline | From 13 May 2027 [2] |
| Penalty | Up to ₹200 crore (Schedule item 3) [5] p.21 |
| A&A as Fiduciary | Yes, if a minor submits a form. A&A does not target children |
| A&A as Processor | The client's duty. Matters for education, coaching, clinic and salon templates |

**Controls this implies for A&A**

- Age statement on every form: "I am 18 or older." Processing to confirm a person is not a child is an
  exempt purpose (Fourth Schedule Part B item 6).
- If a submitter says they are under 18, or it becomes clear later: stop processing, quarantine the
  record, reply only to ask a parent to make contact, and erase if no verifiable parental consent follows.
- No analytics, tracking or ad pixels on any page aimed at or likely used by children. A&A's analytics
  stance (cookieless, no tracking) helps here.
- Template flag `audience_may_include_children` that switches on a parental consent flow and switches off
  tracking. The education template must note which Fourth Schedule exemptions may apply (lawyer to confirm).

---

### B10. Cross-border transfers

| Item | Detail |
|---|---|
| Provisions | Act s.16 [5] p.11; Rule 15 [1] p.30; Rule 13(4) (Significant Data Fiduciaries only) [1] p.29 |
| What it requires | Transfer abroad is allowed except to countries the Central Government notifies as restricted (s.16(1)). Stricter sector laws still apply (s.16(2)). Rule 15: a fiduciary must meet any requirements the Government sets by general or special order about making data available to a foreign State or its agencies |
| Restricted countries notified | **None found.** Trackers say none as of mid to late 2026 (secondary source, search summary only) [22]. No Rule 15 order found. UNCONFIRMED |
| Timeline | From 13 May 2027 [2] |
| Today | SPDI rule 7: sensitive personal data may go to a recipient in India or abroad only if the recipient ensures the same level of protection, and only if needed for the contract or the person consented [15] |
| A&A as Fiduciary | Yes (for example, a host or email service outside India) |
| A&A as Processor | Yes in practice: A&A's choice of vendors decides where client data sits |

**Controls this implies for A&A**

- A data residency register: each service, what data it holds, region, country, vendor contract link.
- Prefer India regions (for example Supabase ap-south-1) where the free tier allows.
- Name the countries or the fact of overseas processing in the notice.
- A watch item to re-check for s.16 notifications and Rule 15 orders before 13 May 2027 and quarterly after.
- CERT-In logs kept in India (B14).

---

### B11. Processors and the valid contract

| Item | Detail |
|---|---|
| Provisions | Act s.8(1), (2), (5), s.6(6), s.8(7)(b) [5] pp.5-8; Rule 6(1)(b), (f) [1] p.26; Rule 8(3) example 2 [1] p.27 |
| What it requires | The fiduciary is responsible for compliance for all processing done by it **or on its behalf by a processor**, whatever any agreement says (s.8(1)). It may use a processor for activities related to offering goods or services **only under a valid contract** (s.8(2)). Security safeguards cover processor processing (s.8(5)). The contract must include security terms (Rule 6(1)(f)). The fiduciary must make processors stop on withdrawal (s.6(6)) and erase on purpose end (s.8(7)(b)). The fiduciary must ensure its processor keeps data and logs for one year before erasure (Rule 8(3) example 2) |
| Timeline | From 13 May 2027 [2] |
| A&A as Fiduciary | Needs valid contracts with its own vendors (hosting, database, email, spam protection) |
| A&A as Processor | Must sign a contract (DPA) with each client whose data it handles |

**Controls this implies for A&A**

- DPA template (Studio) with at least: subject matter, data categories, purposes; act only on the
  client's written instructions; confidentiality; Rule 6 security measures; breach notice to the client
  within a fixed time with the Rule 7 fields; help with rights requests; stop on withdrawal; erase or
  return at the end; keep data and logs for one year where Rule 8(3) needs it; list of sub-processors and
  their regions; audit and information rights; Indian law and jurisdiction.
- Processor register for A&A's own vendors: vendor, service, data, region, contract or DPA link, date
  accepted. This list also feeds the s.11(1)(b) access report.
- A pre-launch checklist item: "DPA signed with client" before any client site goes live with A&A access.

---

### B12. Significant Data Fiduciary

| Item | Detail |
|---|---|
| Provisions | Act s.10 [5] pp.8-9 (as amended by [4]); Rule 13 [1] p.29; Seventh Schedule item 3 [1] p.41 |
| How one becomes an SDF | Only by Central Government notification after assessment of: volume and sensitivity of data, risk to rights, sovereignty and integrity, electoral democracy, security of the State, public order (s.10(1)). It is not self-assessed |
| Extra duties | Data Protection Officer based in India; independent data auditor; periodic Data Protection Impact Assessment; periodic data audit (s.10(2)). Yearly DPIA and audit report to the Board; checks that algorithms do not put rights at risk; keep notified categories of data in India (Rule 13) |
| Notified so far | None found (secondary source, search summary only) [23]. UNCONFIRMED |
| Penalty | Up to ₹150 crore (Schedule item 4) [5] p.21 |
| A&A | A one-person agency handling small volumes of contact and business data does not match any of the s.10(1) factors. It is very unlikely to be notified, but only the Government decides, so this cannot be "confirmed" in advance |

**Controls this implies for A&A**

- None now. Keep the data map current so a future assessment (if ever asked) is easy.
- A watch item for SDF notifications that could name a class covering a client.

---

### B13. Penalties

The Board imposes penalties after an inquiry, if it finds a breach significant (s.33(1)), and must weigh
nature, gravity, duration, type of data, repetition, gain made or loss avoided, mitigation, proportion
and impact (s.33(2)) [5] pp.16-17. The Government may amend the Schedule but may not raise any penalty to
more than twice the original (s.42) [5] p.19. After penalties in two or more cases, the Government may
order public access to the fiduciary's service blocked on the Board's advice (s.37) [5] p.17.

| Schedule item | Breach | Maximum |
|---|---|---|
| 1 | Failure to take reasonable security safeguards (s.8(5)) | ₹250 crore |
| 2 | Failure to notify the Board or affected persons of a breach (s.8(6)) | ₹200 crore |
| 3 | Breach of the children's duties (s.9) | ₹200 crore |
| 4 | Breach of SDF duties (s.10) | ₹150 crore |
| 5 | Breach of a Data Principal's duties (s.15) | ₹10,000 |
| 6 | Breach of a voluntary undertaking (s.32) | Up to the amount for the original breach |
| 7 | Any other breach of the Act or Rules | ₹50 crore |

Source: [5] p.21; headline figures repeated by PIB [10] p.2.

In force: from 13 May 2027 [2]. The latest government record found [13] reports only the June 2026
recruitment advertisement, and the Board portal names no members [7]. So no Board inquiry appears possible
today (UNCONFIRMED). Appeals go to TDSAT within 60 days (s.29) [5] p.15.

**Controls this implies for A&A**

- Keep evidence that each control works (logs, test runs, restore drills, DSR timings). Mitigation and
  timeliness reduce penalties under s.33(2).
- A voluntary-undertaking register is not needed now.

---

### B14. IT Act s.43A, SPDI Rules 2011 and CERT-In Directions

**What applies today**

| Instrument | Key duties | Source |
|---|---|---|
| IT Act s.43A | A body corporate that handles sensitive personal data and is negligent in keeping reasonable security practices, causing wrongful loss or gain, must pay compensation. The Explanation defines "body corporate" to include a firm, **sole proprietorship** or other association doing commercial or professional work | [26] (secondary source, search summary only); [15] rule 2(1)(c) points to that definition |
| SPDI Rules 2011, G.S.R. 313(E), 11 Apr 2011 | Rule 3: sensitive data = passwords, financial details (bank, card), health, sexual orientation, medical records, biometrics. Rule 4: published privacy policy. Rule 5: written consent for sensitive data; tell people the purpose and recipients; keep no longer than needed; let people review and correct; option to refuse and withdraw; **Grievance Officer named on the website, grievances resolved within one month**. Rule 6: disclosure rules. Rule 7: transfers only to equal protection. Rule 8: documented security programme; ISO/IEC 27001 is one standard | [15] |
| CERT-In Directions No. 20(3)/2022-CERT-In, 28 Apr 2022 | Applies to service providers, intermediaries, data centres, **body corporate** and government bodies. (i) Sync all ICT clocks to NIC or NPL NTP servers or ones traceable to them. (ii) Report Annexure I incidents, which include data breach, data leak, website defacement, unauthorised access and attacks on cloud systems, **within 6 hours** of noticing. (iii) Designate a **Point of Contact** and send details to info@cert-in.org.in in the Annexure II format. (iv) Enable logs of all ICT systems and keep them **for a rolling 180 days within Indian jurisdiction**; give them to CERT-In on reporting or on demand. (v) applies to data centres, VPS, cloud and VPN providers only. Effective 60 days after issue | [14] |
| CERT-In FAQs (May 2022) | Said a copy of logs may be stored outside India if produced to CERT-In within a reasonable time. Details differ between commentators | [25] (secondary source, search summary only) |

**What changes on 13 May 2027**

- Act s.44(2) omits IT Act s.43A and s.87(2)(ob), the rule-making power under which the SPDI Rules were
  made [5] p.20; in force 13 May 2027 [2]. Whether the SPDI Rules then lapse entirely is a legal question
  (UNCONFIRMED; see C10).
- The CERT-In Directions rest on IT Act s.70B, which the DPDP Act does not touch [14], [5]. So after
  13 May 2027 both apply side by side: CERT-In within 6 hours, the Board without delay and in detail
  within 72 hours, and each affected person without delay.

**Controls this implies for A&A**

- Today: name a Grievance Officer on the site; publish a privacy policy meeting SPDI rule 4; written
  information security policy (SPDI rule 8); 30-day grievance SLA.
- Today: CERT-In point-of-contact record ready to send (needs owner details); 6-hour incident timer in
  the incident runbook; NTP-synced clocks; logs kept 180 days in India where possible.
- Passwords are sensitive data under SPDI rule 3. Let Supabase Auth hold hashed passwords; never log or
  email passwords.
- Do not collect bank or card numbers (the brief already forbids this; payments go through hosted checkout).

---

### B15. Consent Managers

| Item | Detail |
|---|---|
| Provisions | Act s.2(g), s.6(7)-(9) [5] pp.2, 6; Rule 4 and First Schedule [1] pp.25, 32-34 |
| What they are | A person registered with the Board who acts as a single point of contact through which a person can give, manage, review and withdraw consent on an accessible, transparent and interoperable platform |
| Conditions (First Schedule Part A) | Company incorporated in India; net worth **not less than ₹2 crore**; sound finances and management; fit and proper directors; conflict-of-interest clauses in MoA and AoA; independent certification of the platform against Board standards |
| Duties (Part B) | Cannot read the data it routes; keeps records of consents, notices and sharing for **at least 7 years**; machine-readable records on request; no sub-contracting; fiduciary capacity to the person; publish ownership details; audits reported to the Board |
| In force | Rule 4 and s.6(9) since **13 Nov 2026** [2], [8] |
| Registration | Online at dpbi.gov.in: eligibility check, 17 documents, CIN login with OTP to the MCA-registered email, Board review, registration ID on approval [7], [8] |
| Registered so far | No public register seen on the portal on 2026-11-22. A Lok Sabha question of Aug 2026 asked; the answer did not say [13]. UNCONFIRMED |
| A&A | Not a Consent Manager and does not qualify. Using one is optional: s.6(7) lets the person choose one; it does not force fiduciaries to integrate |

**Controls this implies for A&A**

- None now. Keep consent records structured (B2) so that a Consent Manager integration could be added
  later if a client needs one.

---

## C. Unclear points that need a lawyer

1. **Exact start date.** Gazette dated 13 Nov 2025; uploaded 14 Nov; PIB first said 14 Nov. Is phase 3
   13 May 2027 or 14 May 2027? A&A plans for 13 May 2027.
2. **Acceleration.** The January 2026 proposal to cut 18 months to 12 was not notified. Could the
   Government still bring dates forward by amending Rule 1? What notice would A&A get?
3. **Rule 14(3) wording.** The sentence is garbled in the Gazette and not corrected. Does the 90-day cap
   apply to access, correction and erasure requests, or only to grievances? (A&A will use 30 days.)
4. **Enquiry forms: consent or legitimate use?** Can A&A rely on s.7(a) to answer an enquiry the person
   sent, with consent only for extras like marketing? If A&A uses a required consent checkbox to submit
   an enquiry, is that consent still "unconditional"? Is a s.5 notice needed for s.7(a) data, given that
   "specified purpose" is defined by the notice?
5. **One-year floor vs erasure.** How do Rule 8(3) (keep personal data and logs for at least a year) and
   s.12(3) (erase on request) fit together? Is a restricted hold store acceptable? Does Rule 8(3) cover
   the full personal data or only what is needed for the Seventh Schedule purposes?
6. **A&A's role on client work.** When A&A builds and hosts a client site, is A&A a processor, a joint
   fiduciary, or neither (if it never touches the data)? What makes a contract "valid" under s.8(2)?
   Are click-through terms or DPAs from free-tier vendors (Netlify, Supabase, email providers) enough?
7. **Processor liability.** The Act puts duties on fiduciaries. Can the Board penalise a processor
   directly (for example under Schedule item 7, "any other provision", against "a person")?
8. **Lead finder data.** Business listings often name a sole proprietor or give a personal mobile. Does
   the s.3(c)(ii) exclusion (data made public by the person) cover data A&A pulls from Google Places?
   Does the brief's "business information only" rule need more than that?
9. **A&A's legal form.** Is A&A a sole proprietorship, firm or company? That decides whether it is a
   "body corporate" for s.43A, the SPDI Rules and the CERT-In Directions today, and whether CERT-In's
   6-hour reporting binds a one-person agency.
10. **SPDI Rules after 13 May 2027.** Once s.43A and s.87(2)(ob) are omitted, do the SPDI Rules lapse,
    or does anything survive (for example under the General Clauses Act)?
11. **CERT-In logs in India.** Must A&A keep 180 days of logs physically in India if its free-tier hosts
    store logs abroad or for a short time? How much does the May 2022 FAQ relaxation help?
12. **Breach reporting channel.** How will the Board accept breach intimations? Nothing is published yet.
13. **Children.** Is a self-declared "I am 18 or older" enough due diligence under Rule 10 for a contact
    form? For the education template, which Fourth Schedule exemptions apply?
14. **Language of notice.** Does s.5(3) need A&A to offer translations, or is English alone one of the
    permitted options? When must Hindi and Marathi versions exist?
15. **Other retention laws.** Which laws require A&A to keep invoices, quotes and client records, and for
    how long (GST and income-tax rules)? UNCONFIRMED here; not researched in this note.
16. **Board complaint link in the notice.** What should Rule 3(c)(iii) point to before the Board accepts
    complaints against fiduciaries?
17. **Startup exemption.** If A&A is ever recognised as a startup, could a future s.17(3) notification
    remove s.5, s.8(3), s.8(7), s.10 and s.11 duties? None is notified now.
18. **Supreme Court petitions.** The challenge to s.44(3) concerns RTI. Confirm it does not affect A&A's
    duties.

---

## Sources

All accessed 2026-11-22.

**Primary (government)**

1. G.S.R. 846(E), Digital Personal Data Protection Rules, 2025. Gazette of India Extraordinary No. 760,
   Part II s.3(i), dated 13 Nov 2025 (code CG-DL-E-14112025-267650). English text on pages 24-41.
   Copy read: https://dpbi.gov.in/wp-content/uploads/2026/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
   (41 pages, SHA-256 `eabc7d05e013144615d78ddc0e8b9c9aac1920e814f4fad38ce6560951f5aa08`).
   Same file name as the MeitY copy https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
   (HTTP 403 to automated fetch). eGazette link https://egazette.gov.in/WriteReadData/2025/267650.pdf
   (reported by [16]; TLS error, not opened). Also cross-read a third-party English extract,
   https://dpdpa.com/DPDP_Rules_2025_English_only.pdf.
2. G.S.R. 843(E), commencement notification under Act s.1(2), 13 Nov 2025, Gazette No. 757
   (code CG-DL-E-14112025-267647). https://dpbi.gov.in/wp-content/uploads/2026/11/Enforcement-Timeline-for-the-DPDP-Act.pdf
3. G.S.R. 892(E), Corrigenda to G.S.R. 846(E), 10 Dec 2025, Gazette No. 806 of 11 Dec 2025.
   https://dpbi.gov.in/wp-content/uploads/2026/11/3c7ebbae0e5456f493f486e6845df86b.pdf
4. S.O. 5458(E), Digital Personal Data Protection (Removal of Difficulties) Order, 2026, 5 Oct 2026,
   Gazette No. 5248 of 6 Oct 2026. https://dpbi.gov.in/wp-content/uploads/2026/11/1791395303509.pdf
5. Digital Personal Data Protection Act, 2023 (No. 22 of 2023), Gazette of India Extraordinary No. 25,
   11 Aug 2023, copy hosted by TRAI. Page numbers above refer to this Gazette.
   https://www.trai.gov.in/sites/default/files/2024-09/DPDT_11082024.pdf
6. India Code, DPDP Act 2023 (section text; lists the Rules, the corrigendum and three notifications of
   13 Nov 2025). https://indiacode.gov.in/act/c058fa9f-eaf0-4ca3-98f1-3443b087bca9/sections
7. Data Protection Board of India portal, home page ("Last Updated: 13-11-2026"). https://dpbi.gov.in/
8. Data Protection Board of India, FAQs. https://dpbi.gov.in/faqs/
9. PIB, "Government notifies DPDP Rules to empower citizens and protect privacy", 14 Nov 2025,
   Release ID 2190014. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190014
10. PIB Backgrounder, "DPDP Rules, 2025 Notified", 17 Nov 2025.
    https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
11. PIB, "Simplified compliance framework for start-ups and certain data fiduciaries under DPDP Act and
    Rules", 3 Dec 2025, Release ID 2198217. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2198217
12. PIB, "Government Highlights Digital India Initiatives ...", 5 Aug 2026, Release ID 2294910.
    https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294910
13. Lok Sabha Unstarred Question No. 3960, answered 12 Aug 2026, "Appointment of Chairperson and Members
    of Data Protection Board of India". https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU3960_GyWSTk.pdf
14. CERT-In Directions under IT Act s.70B(6), No. 20(3)/2022-CERT-In, 28 Apr 2022.
    https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
15. IT (Reasonable security practices and procedures and sensitive personal data or information) Rules,
    2011, G.S.R. 313(E), 11 Apr 2011, India Code copy.
    https://indiacode.gov.in/server/api/core/bitstreams/e9545daf-b012-49cd-a697-388039b9b7e0/content

**Secondary**

16. dpdprules.org, "DPDP Act PDF and DPDP Rules 2025 PDF: Official Documents" (instrument numbers,
    eGazette links, 2026 items; page says sources last verified 28 Oct 2026). (secondary source)
    https://dpdprules.org/documents
17. dpdpa.dcomply.in, "DPDP updates feed". (secondary source) https://dpdpa.dcomply.in/updates/
18. Business Standard, "Meity may cut compliance timeline for key DPDP rules to 12 months", Jan 2026.
    (secondary source, search summary only; page returned HTTP 403)
    https://www.business-standard.com/technology/tech-news/meity-may-cut-compliance-timeline-for-key-dpdp-rules-to-12-months-126012201293_1.html
19. S.S. Rana & Co., "MeitY plans to cut short DPDP Compliance Timeline and Notify Cross Border
    Restrictions for SDFs". (secondary source, search summary only)
    https://ssrana.in/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs/
20. dpdprules.org, "DPDP deadline: is the 18 month window being cut to 12 months?" (secondary source,
    search summary only) https://dpdprules.org/blog/dpdp-18-months-to-12-months-proposal
21. Board status trackers: India Data Law, "Is the Data Protection Board of India operational?"
    https://indiadatalaw.org/is-the-board-operational/ ; LiveLaw, "India's Data Protection Board:
    Established In Law, Absent In Fact" https://www.livelaw.in/articles/india-data-protection-board-established-law-543751
    (secondary source, search summary only)
22. Legal500, "Cross-Border Data Transfers Under India's DPDP Act: Rules, Restrictions And Compliance
    Roadmap For 2027". (secondary source, search summary only)
    https://www.legal500.com/intelligence/india/privacy/cross-border-data-transfers-under-indias-dpdp-act-rules-restrictions-and-compliance-roadmap-for-2027
23. King Stubb & Kasiva, "DPDP compliance for startups and MSMEs"
    https://ksandk.com/data-protection-and-data-privacy/dpdp-compliance-for-startups-msmes/ ; Taxmann,
    "Exemptions under DPDP Act" https://www.taxmann.com/post/blog/exemptions-under-dpdp-act
    (secondary source, search summary only)
24. Supreme Court petitions: Fox Mandal, "Supreme Court hearing DPDP Act challenges to RTI"
    https://foxmandal.in/News/supreme-court-hearing-dpdp-act-challenges-to-rti/ ; LiveLaw, reference to
    larger bench https://www.livelaw.in/amp/top-stories/supreme-court-refers-pleas-challenging-dpdp-act-amendment-to-rti-act-to-larger-bench-523266
    (secondary source, search summary only)
25. Khaitan & Co., "Decoding the new CERT-In Directions: Government releases the much-awaited FAQs".
    (secondary source, search summary only)
    https://khaitanco.com/thought-leaderships/Decoding-the-new-CERT-In-Directions:-Government-releases-the-much-awaited-FAQs
26. Indian Kanoon, "Section 43A in The Information Technology Act, 2000". (secondary source, search
    summary only) https://indiankanoon.org/doc/76191164/
27. JSA, "Prism InfoTech November 2025: DPDP Rules". (secondary source, search summary only)
    https://www.jsalaw.com/wp-content/uploads/2025/11/JSA-Prism-InfoTech-November-2025-DPDP-Rules.Final_.pdf
